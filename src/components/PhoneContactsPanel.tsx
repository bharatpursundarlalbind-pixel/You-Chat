import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Contact,
  Copy,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  isContactPickerSupported,
  parseVCardFile,
  pickPhoneContacts,
} from '../lib/contacts';
import { db } from '../lib/firebase';
import {
  addPhoneContact,
  deletePhoneContact,
  getOrCreateDirectConversation,
  inviteAndMessageContact,
  refreshContactMatch,
} from '../services/chatService';
import type { PhoneContact } from '../types/chat';
import { Avatar } from './Avatar';

interface ActiveShareInfo {
  contactId: string;
  inviteUrl: string;
  messageText: string;
  smsHref: string;
  whatsAppHref: string;
}

export function PhoneContactsPanel({ accent = 'blue' }: { accent?: 'blue' | 'purple' }) {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const vcfInputRef = useRef<HTMLInputElement>(null);

  const [contacts, setContacts] = useState<PhoneContact[]>([]);
  const [search, setSearch] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeShare, setActiveShare] = useState<ActiveShareInfo | null>(null);
  const [copiedContactId, setCopiedContactId] = useState<string | null>(null);

  const pickerAvailable = isContactPickerSupported();

  useEffect(() => {
    if (!profile?.uid) return;
    const q = query(collection(db, 'profiles', profile.uid, 'contacts'), limit(200));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PhoneContact)
          .sort((a, b) => a.name.localeCompare(b.name));
        setContacts(list);
      },
      () => {
        // Ignore transient permission errors before verification finishes
      },
    );
  }, [profile?.uid]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q),
    );
  }, [contacts, search]);

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setAdding(true);
    try {
      const saved = await addPhoneContact({
        owner: profile,
        name: nameInput,
        phone: phoneInput,
        email: emailInput,
        source: 'manual',
      });
      setNameInput('');
      setPhoneInput('');
      setEmailInput('');
      if (saved.matchedUid) {
        showToast(`${saved.name} is already on YOU CHAT! You can chat now.`, 'success');
      } else {
        try {
          const info = await inviteAndMessageContact({ owner: profile, contact: saved });
          setActiveShare({
            contactId: saved.id,
            inviteUrl: info.inviteUrl,
            messageText: info.messageText,
            smsHref: info.smsHref,
            whatsAppHref: info.whatsAppHref,
          });
          showToast(`${saved.name} added! Invite link & SMS/WhatsApp ready below.`, 'success');
        } catch {
          showToast(`${saved.name} added to your contacts.`, 'success');
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add contact', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handlePickFromPhone = async () => {
    if (!profile) return;
    if (!pickerAvailable) {
      showToast(
        'Direct phone book picker works on Android Chrome. On iPhone or Desktop, use "Import .VCF" or add the contact below.',
        'info',
      );
      return;
    }
    setImporting(true);
    try {
      const picked = await pickPhoneContacts();
      if (picked.length === 0) {
        showToast('No phone numbers selected.', 'info');
        return;
      }
      let matchedCount = 0;
      for (const item of picked.slice(0, 40)) {
        const saved = await addPhoneContact({
          owner: profile,
          name: item.name,
          phone: item.phone,
          email: item.email,
          source: 'phone_book',
        });
        if (saved.matchedUid) matchedCount += 1;
      }
      showToast(
        `Imported ${picked.length} contact(s)${matchedCount > 0 ? ` (${matchedCount} already on YOU CHAT)` : ''}`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not import phone contacts', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleVcfImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !profile) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Contact file must be under 2 MB.', 'error');
      return;
    }
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = parseVCardFile(text);
      if (parsed.length === 0) {
        showToast('No valid phone numbers found in that .vcf file.', 'error');
        return;
      }
      let matchedCount = 0;
      for (const item of parsed.slice(0, 50)) {
        const saved = await addPhoneContact({
          owner: profile,
          name: item.name,
          phone: item.phone,
          email: item.email,
          source: 'vcf',
        });
        if (saved.matchedUid) matchedCount += 1;
      }
      showToast(
        `Imported ${Math.min(parsed.length, 50)} contact(s)${matchedCount > 0 ? ` (${matchedCount} matched on YOU CHAT)` : ''}`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to parse .vcf file', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleStartChat = async (contact: PhoneContact) => {
    if (!profile || !contact.matchedUid) return;
    setBusyId(contact.id);
    try {
      const convId = await getOrCreateDirectConversation(profile.uid, contact.matchedUid);
      navigate(`/chat/${convId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open chat', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleInviteAndMessage = async (contact: PhoneContact) => {
    if (!profile) return;
    setBusyId(contact.id);
    try {
      const info = await inviteAndMessageContact({ owner: profile, contact });
      setActiveShare({
        contactId: contact.id,
        inviteUrl: info.inviteUrl,
        messageText: info.messageText,
        smsHref: info.smsHref,
        whatsAppHref: info.whatsAppHref,
      });
      showToast('Invite message ready to send via SMS or WhatsApp', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not prepare invite message', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyMessage = async (contactId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedContactId(contactId);
      showToast('Invite message copied', 'success');
      setTimeout(() => {
        setCopiedContactId((curr) => (curr === contactId ? null : curr));
      }, 2000);
    } catch {
      showToast('Copy failed. Please copy the message manually.', 'error');
    }
  };

  const handleNativeShare = async (contact: PhoneContact, info: ActiveShareInfo) => {
    if (typeof navigator.share !== 'function') {
      await handleCopyMessage(contact.id, info.messageText);
      return;
    }
    try {
      await navigator.share({
        title: 'Join me on YOU CHAT',
        text: info.messageText,
        url: info.inviteUrl,
      });
    } catch {
      // User cancelled share sheet
    }
  };

  const handleRefreshMatch = async (contact: PhoneContact) => {
    if (!profile) return;
    setBusyId(contact.id);
    try {
      const matched = await refreshContactMatch(profile.uid, contact);
      showToast(
        matched
          ? `${contact.name} is now on YOU CHAT! Click Chat Now.`
          : `${contact.name} has not registered their phone number yet.`,
        matched ? 'success' : 'info',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Match check failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (contact: PhoneContact) => {
    if (!profile) return;
    try {
      await deletePhoneContact(profile.uid, contact.id);
      if (activeShare?.contactId === contact.id) setActiveShare(null);
      showToast(`Removed ${contact.name}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const primaryBtnClass =
    accent === 'purple'
      ? 'bg-purple-600 hover:bg-purple-700 text-white'
      : 'bg-blue-600 hover:bg-blue-700 text-white';

  return (
    <div className="space-y-5">
      {/* Import & Add Contact Controls */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Contact className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Add Member by Mobile Number &amp; Link
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Enter a member&apos;s mobile number or import from your phone contacts to get their invite link, message via SMS/WhatsApp, or chat right away.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={handlePickFromPhone}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${primaryBtnClass}`}
            >
              <Phone className="w-3.5 h-3.5" />
              {importing ? 'Importing...' : 'Pick Phone Contacts'}
            </button>

            <input
              ref={vcfInputRef}
              type="file"
              accept=".vcf,text/vcard"
              onChange={handleVcfImport}
              className="hidden"
            />
            <button
              type="button"
              disabled={importing}
              onClick={() => vcfInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Import .VCF
            </button>
          </div>
        </div>

        <form
          onSubmit={handleManualAdd}
          className="grid sm:grid-cols-12 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800"
        >
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Contact Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Mobile Number
            </label>
            <input
              type="tel"
              required
              maxLength={32}
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Email (Optional)
            </label>
            <input
              type="email"
              maxLength={120}
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="friend@email.com"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={adding}
              className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap disabled:opacity-60 ${primaryBtnClass}`}
            >
              <Plus className="w-3.5 h-3.5" />
              {adding ? 'Adding...' : 'Add Member'}
            </button>
          </div>
        </form>
      </div>

      {/* Contacts List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono-num">
            Saved Contacts ({filteredContacts.length})
          </p>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search contact or number..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#141C31] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {filteredContacts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No phone contacts saved yet. Click &ldquo;Pick Phone Contacts&rdquo;, import a .vcf file, or add a contact above to message and invite them.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filteredContacts.map((contact) => {
              const isBusy = busyId === contact.id;
              const shareOpen = activeShare?.contactId === contact.id ? activeShare : null;

              return (
                <div key={contact.id} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={contact.name} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {contact.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num truncate">
                          {contact.phone} &middot;{' '}
                          {contact.matchedUid ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-sans font-medium inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              On YOU CHAT
                            </span>
                          ) : contact.inviteStatus === 'invited' ? (
                            <span className="text-blue-600 dark:text-blue-400 font-sans font-medium">
                              Invite sent
                            </span>
                          ) : (
                            <span className="font-sans">Not on YOU CHAT yet</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {contact.matchedUid ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStartChat(contact)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${primaryBtnClass}`}
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          {isBusy ? 'Opening...' : 'Chat Now'}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleInviteAndMessage(contact)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${primaryBtnClass}`}
                          >
                            <Send className="w-3.5 h-3.5" />
                            {isBusy ? 'Preparing...' : 'Message & Invite'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRefreshMatch(contact)}
                            title="Check if contact joined YOU CHAT"
                            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDelete(contact)}
                        title="Remove contact"
                        className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {shareOpen && (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#131B2E] border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        {shareOpen.messageText}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={shareOpen.smsHref}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Send SMS
                        </a>
                        <a
                          href={shareOpen.whatsAppHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() => handleNativeShare(contact, shareOpen)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Share
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(contact.id, shareOpen.messageText)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {copiedContactId === contact.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy Text
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
