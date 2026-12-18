import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { Ban, CheckCircle2, Flag, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AdminShell } from '../../components/AdminShell';
import { formatShortTime } from '../../components/AppShell';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { db } from '../../lib/firebase';
import { adminReviewReport, adminUpdateUserStatus } from '../../services/chatService';
import type { ReportStatus, UserProfile, UserReport } from '../../types/chat';

export function AdminReportsPage() {
  const { firebaseUser, hasFirestoreAdminRole } = useAuth();
  const { showToast } = useToast();

  const [reports, setReports] = useState<UserReport[]>([]);
  const [profilesMap, setProfilesMap] = useState<Record<string, UserProfile>>({});
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [notes, setNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    const unsubR = hasFirestoreAdminRole
      ? onSnapshot(
          query(collection(db, 'user_reports'), orderBy('createdAt', 'desc'), limit(100)),
          (snap) => setReports(snap.docs.map((d) => d.data() as UserReport)),
          () => {},
        )
      : () => {};
    const unsubP = onSnapshot(
      hasFirestoreAdminRole
        ? query(collection(db, 'profiles'), limit(150))
        : query(collection(db, 'profiles'), where('status', '==', 'active'), limit(150)),
      (snap) => {
        const next: Record<string, UserProfile> = {};
        snap.docs.forEach((d) => {
          next[d.id] = d.data() as UserProfile;
        });
        setProfilesMap(next);
      },
      () => {},
    );
    return () => {
      unsubR();
      unsubP();
    };
  }, [hasFirestoreAdminRole]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return reports;
    return reports.filter((r) => r.status === statusFilter);
  }, [reports, statusFilter]);

  return (
    <AdminShell title="Moderation Queue" subtitle="Review reported messages, user reports, and account suspensions">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800 w-fit overflow-x-auto">
          {(['all', 'pending', 'reviewed', 'resolved', 'dismissed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                statusFilter === st
                  ? 'bg-purple-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-10 text-center">
            <Flag className="w-9 h-9 text-slate-400 mx-auto" />
            <p className="mt-3 text-sm font-semibold">No reports in this queue</p>
            <p className="mt-1 text-xs text-slate-500">
              User-submitted message and profile reports will appear here for review.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((rep) => {
              const reporter = profilesMap[rep.reporterId];
              const reported = profilesMap[rep.reportedUserId];
              return (
                <div
                  key={rep.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {reported?.fullName || rep.reportedUserId}
                      </span>{' '}
                      reported by{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {reporter?.fullName || rep.reporterId}
                      </span>{' '}
                      · <span className="font-mono-num">{formatShortTime(rep.createdAt)}</span>
                    </div>
                    <span
                      className={`text-xs font-semibold capitalize ${
                        rep.status === 'pending'
                          ? 'text-amber-600 dark:text-amber-400'
                          : rep.status === 'resolved'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {rep.status}
                    </span>
                  </div>

                  <p className="text-sm text-slate-800 dark:text-slate-200 font-medium">
                    Reason: {rep.reason}
                  </p>

                  {rep.messageExcerpt && (
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-[#131B2E] text-xs text-slate-600 dark:text-slate-300">
                      Reported message: &ldquo;{rep.messageExcerpt}&rdquo;
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
                    <input
                      type="text"
                      value={notes[rep.id] ?? rep.resolutionNote ?? ''}
                      onChange={(e) => setNotes((p) => ({ ...p, [rep.id]: e.target.value }))}
                      placeholder="Add moderator resolution note..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B2E] text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!firebaseUser) return;
                          await adminReviewReport({
                            adminId: firebaseUser.uid,
                            adminEmail: firebaseUser.email || '',
                            reportId: rep.id,
                            status: 'resolved',
                            resolutionNote: notes[rep.id] || 'Resolved by moderator',
                          });
                          showToast('Report marked resolved', 'success');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolve
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          if (!firebaseUser) return;
                          await adminReviewReport({
                            adminId: firebaseUser.uid,
                            adminEmail: firebaseUser.email || '',
                            reportId: rep.id,
                            status: 'dismissed',
                            resolutionNote: notes[rep.id] || 'Dismissed after review',
                          });
                          showToast('Report dismissed', 'info');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Dismiss
                      </button>

                      {reported && reported.status === 'active' && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!firebaseUser) return;
                            await adminUpdateUserStatus({
                              adminId: firebaseUser.uid,
                              adminEmail: firebaseUser.email || '',
                              targetUid: reported.uid,
                              status: 'suspended',
                            });
                            await adminReviewReport({
                              adminId: firebaseUser.uid,
                              adminEmail: firebaseUser.email || '',
                              reportId: rep.id,
                              status: 'resolved',
                              resolutionNote: notes[rep.id] || 'Account suspended',
                            });
                            showToast(`Suspended ${reported.fullName}`, 'info');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Suspend User
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
