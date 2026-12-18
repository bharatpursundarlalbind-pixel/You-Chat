import { AppShell } from '../components/AppShell';
import { PhoneContactsPanel } from '../components/PhoneContactsPanel';

export function ContactsPage() {
  return (
    <AppShell>
      <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-[#070B14] p-5 sm:p-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Contacts &amp; Invites
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Add people from your mobile phone contacts, message them to join YOU CHAT, and start chatting immediately.
            </p>
          </div>
          <PhoneContactsPanel accent="blue" />
        </div>
      </div>
    </AppShell>
  );
}
