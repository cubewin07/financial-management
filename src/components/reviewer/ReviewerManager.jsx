import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Eye,
  EyeOff,
  UserPlus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Plus,
} from 'lucide-react';
import { CustomInput } from '../ui/forms';
import { useConfirm } from '../../context/ConfirmationContext';
import { displayName } from '../../utils/reviewInsights';
import { CARD, FOCUS } from './styles';

export default function ReviewerManager({
  myReviewers = [],
  onAddReviewer,
  onRemoveReviewer,
  className = '',
}) {
  const confirm = useConfirm();

  const [reviewerEmail, setReviewerEmail] = useState('');
  const [isAddingReviewer, setIsAddingReviewer] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const [reviewerError, setReviewerError] = useState('');
  const [reviewerSuccess, setReviewerSuccess] = useState('');
  const [showInviteForm, setShowInviteForm] = useState(myReviewers.length === 0);
  const successTimerRef = useRef(null);
  const removingIdRef = useRef(null);

  useEffect(() => () => {
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
  }, []);

  const scheduleClearSuccess = (ms) => {
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
    successTimerRef.current = setTimeout(() => {
      successTimerRef.current = null;
      setReviewerSuccess('');
    }, ms);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = reviewerEmail.trim();
    if (!cleanEmail) {
      setReviewerError('Please enter an email address.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setReviewerError('Please enter a valid email address.');
      return;
    }

    if (!onAddReviewer) return;

    setIsAddingReviewer(true);
    setReviewerError('');
    setReviewerSuccess('');

    try {
      const res = await onAddReviewer(cleanEmail);
      if (res?.success) {
        setReviewerSuccess(res.message || 'Reviewer added.');
        setReviewerEmail('');
        scheduleClearSuccess(4000);
      } else {
        setReviewerError(res?.message || 'They weren’t added. Try again.');
      }
    } catch (err) {
      setReviewerError(err?.message || 'They weren’t added. Try again.');
    } finally {
      setIsAddingReviewer(false);
    }
  };

  const handleRemoveClick = async (memberUserId, email) => {
    if (removingIdRef.current) return;
    removingIdRef.current = memberUserId;
    try {
      const isConfirmed = await confirm({
        title: 'Remove this reviewer?',
        message: `${email} will no longer see your spending or leave comments.`,
        description: 'You can invite them again at any time.',
        confirmText: 'Remove reviewer',
        cancelText: 'Cancel',
        variant: 'danger',
      });

      if (isConfirmed && onRemoveReviewer) {
        setRemovingId(memberUserId);
        setReviewerError('');
        setReviewerSuccess('');
        const res = await onRemoveReviewer(memberUserId);
        if (res && !res.success) {
          setReviewerError(res.message || 'They weren’t removed. Try again.');
        } else {
          setReviewerSuccess('Reviewer removed.');
          scheduleClearSuccess(3000);
        }
      }
    } catch (err) {
      setReviewerError(err?.message || 'They weren’t removed. Try again.');
    } finally {
      removingIdRef.current = null;
      setRemovingId(null);
    }
  };

  return (
    <div className={`${CARD} p-5 sm:p-7 space-y-5 ${className}`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3 pb-1">
        <div className="flex items-start gap-3 min-w-0">
          <div className="min-w-0">
            <h2 className="card-title">
              Who can review your budget
            </h2>
            <p className="card-eyebrow mt-0.5">
              They can read your spending and leave comments, but not change anything
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowInviteForm((prev) => !prev)}
          className={`btn-secondary min-h-[44px] sm:min-h-[36px] px-3.5 rounded-xl text-xs shrink-0`}
        >
          <Plus size={14} className={showInviteForm ? 'rotate-45 transition-transform' : 'transition-transform'} />
          <span>{showInviteForm ? 'Close' : 'Invite'}</span>
        </button>
      </div>

      {/* Collapsible Privacy Details */}
      <details className="group rounded-2xl bg-white/[0.03] px-3.5 py-2 text-sm">
        <summary className="min-h-[44px] sm:min-h-0 flex items-center justify-between cursor-pointer font-bold text-slate-300 select-none py-0.5">
          <span className="flex items-center gap-1.5 text-slate-400 group-hover:text-slate-200">
            <Eye size={14} className="text-purple-400" />
            <span>What reviewers can see</span>
          </span>
          <ChevronDown size={14} className="text-slate-400 group-open:rotate-180 transition-transform" />
        </summary>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 mt-2 border-t border-white/[0.04]">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-emerald-400">
              <Eye size={13} />
              <span>They can see</span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Spending by category, individual transactions and your monthly budget
            </p>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-slate-400">
              <EyeOff size={13} />
              <span>They never see</span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Bank accounts, investments, savings goals, income and receipts
            </p>
          </div>
        </div>
      </details>

      {/* Collapsible Invite Form */}
      <AnimatePresence>
        {showInviteForm && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            noValidate
            onSubmit={handleAddSubmit}
            className="space-y-3 overflow-hidden pt-1 px-1 -mx-1 pb-1 -mb-1"
          >
            <label htmlFor="reviewer-invite-email" className="block text-xs font-semibold text-slate-300">
              Their email
            </label>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="flex-1">
                <CustomInput
                  id="reviewer-invite-email"
                  type="email"
                  placeholder="dad@example.com"
                  value={reviewerEmail}
                  onChange={(e) => {
                    setReviewerEmail(e.target.value);
                    if (reviewerError) setReviewerError('');
                  }}
                  className="w-full text-xs sm:text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={isAddingReviewer || !reviewerEmail.trim()}
                className={`btn-primary h-11 px-5 rounded-xl text-sm shrink-0`}
              >
                <UserPlus size={16} />
                <span>{isAddingReviewer ? 'Adding…' : 'Add reviewer'}</span>
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Feedback Messages */}
      <AnimatePresence>
        {reviewerError && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2"
          >
            <AlertCircle size={15} className="shrink-0 text-rose-400" />
            <span>{reviewerError}</span>
          </motion.div>
        )}

        {reviewerSuccess && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-center gap-2"
          >
            <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
            <span>{reviewerSuccess}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reviewers List */}
      <div className="space-y-3 pt-1">
        {myReviewers.length === 0 ? (
          <div className="py-3 text-sm text-slate-400">
            Only you can see your budget. Invite someone to change that.
          </div>
        ) : (
          <div className="ruled-list">
            {myReviewers.map((rev) => {
              const name = displayName(rev.member_email);
              const initial = name.charAt(0).toUpperCase() || 'R';

              return (
                <div
                  key={rev.id || rev.member_user_id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-400/20 text-purple-300 flex items-center justify-center font-bold text-xs shrink-0">
                      {initial}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {name}
                      </p>
                      <p className="text-xs text-slate-400 truncate mt-0.5">
                        {rev.member_email}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(removingId)}
                    onClick={() => handleRemoveClick(rev.member_user_id, rev.member_email)}
                    title="Remove reviewer"
                    aria-label={`Remove ${rev.member_email}`}
                    className={`w-11 h-11 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0 ${FOCUS}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
