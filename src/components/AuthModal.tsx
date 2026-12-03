import { useState } from 'react';
import { Button } from './ui/button';
import { track } from '@/lib/track';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent } from './ui/dialog';
import { Loader2, AlertCircle, ExternalLink, Eye, EyeOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';

interface AuthModalProps {
  mode: 'signin' | 'signup';
  onClose: () => void;
  onSuccess: () => void;
  onToggleMode: () => void;
  prefilledEmail?: string | null;
}

export function AuthModal({ mode: _mode, onClose, onSuccess, onToggleMode: _onToggleMode, prefilledEmail }: AuthModalProps) {
  const [email, setEmail] = useState(prefilledEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [bhFound, setBhFound] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [notFound, setNotFound] = useState(false);
  const navigate = useNavigate();
  const goToJoin = (e: React.MouseEvent) => { e.preventDefault(); onClose(); navigate('/join'); };

  const isFromBH = !!prefilledEmail;

  const validateEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const validatePassword = (password: string) => password.length >= 6;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotFound(false);
    setStatusMessage('');

    if (!validateEmail(email)) {
      setError('Please enter a valid email address');
      return;
    }
    if (!validatePassword(password)) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);

    try {
      // Step 1: Try signing in with existing Crescendo auth account
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (!signInError && data.user) {
        track('login_completed');
        toast.success('Welcome back! 👋');
        onSuccess();
        return;
      }

      // Step 2: Sign-in failed — check BH via verify-universal-auth (server-side)
      if (signInError) {
        setStatusMessage('Checking your NCTR account...');

        try {
          const { data: verifyData, error: verifyError } = await supabase.functions.invoke(
            'verify-universal-auth',
            {
              body: {
                email: email.trim(),
                action: 'check_bh_account',
              },
            }
          );

          if (verifyError) {
            console.error('verify-universal-auth error:', verifyError.message);
          }

          const profileExists = verifyData?.success === true;

          if (profileExists) {
            // BH account found — a one-time sign-in link was emailed to this
            // address. No shared password exists, so we never auto sign in here.
            setBhFound(true);
            track('universal_auth_link_sent');

            if (verifyData?.magic_link_sent) {
              setStatusMessage('');
              setError('');
              toast.success('Check your email — we sent you a secure sign-in link.');
              setError('Your NCTR account was found. We emailed a one-time sign-in link to ' + email.trim() + '. Open it to finish signing in.');
            } else {
              setStatusMessage('');
              setError('Your NCTR account was found, but we could not email your sign-in link. Sign in from Bounty Hunter to continue.');
            }
            return;
          } else {

            // No account found on BH
            setError('');
            setStatusMessage('');
            setBhFound(false);
            setNotFound(!!verifyData?.not_found);
            setError(
              verifyData?.not_found
                ? "We couldn't find an account with that email. Join the alliance to create one."
                : (verifyData?.error || 'Sign-in is temporarily unavailable. Try again in a minute.')
            );
          }
        } catch (fetchErr) {
          console.error('Universal auth check failed:', fetchErr);
          if (signInError.message.includes('Invalid login credentials')) {
            setError('Incorrect email or password. If you signed up on Bounty Hunter, make sure you\'re using the same email.');
          } else if (signInError.message.includes('Email not confirmed')) {
            setError('Please verify your email first. Check your inbox for a confirmation link.');
          } else {
            setError('Something went wrong. Please try again.');
          }
        }
      }
    } catch (err) {
      setError('Something unexpected happened. Please try again.');
      console.error('Auth error:', err);
    } finally {
      setLoading(false);
      setStatusMessage('');
    }
  };

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent
        className="sm:max-w-[420px] p-0 border-0 overflow-hidden"
        style={{
          backgroundColor: '#1A1A1A',
          borderRadius: '0px',
        }}
      >
        <div className="px-8 pt-10 pb-8 flex flex-col items-center">
          {/* NCTR Logo */}
          <div className="mb-6 flex flex-col items-center gap-3">
            <div
              style={{
                fontFamily: "'Barlow Condensed', sans-serif",
                fontWeight: 900,
                fontSize: '36px',
                letterSpacing: '0.08em',
                color: '#E2FF6D',
                lineHeight: 1,
              }}
            >
              CRESCENDO
            </div>
            <p
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: '14px',
                color: '#8A8A88',
                letterSpacing: '0.02em',
              }}
            >
              Your status. Your rewards.
            </p>
          </div>

          {/* BH Welcome Banner */}
          {isFromBH && !statusMessage && !bhFound && (
            <div
              className="w-full mb-4 p-3"
              style={{
                backgroundColor: 'rgba(226, 255, 109, 0.1)',
                border: '1px solid rgba(226, 255, 109, 0.25)',
              }}
            >
              <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '13px', color: '#E2FF6D' }}>
                Welcome from Bounty Hunter — sign in with your BH password
              </p>
            </div>
          )}

          {statusMessage && (
            <div
              className="w-full mb-4 p-3 flex items-center gap-2"
              style={{
                backgroundColor: 'rgba(226, 255, 109, 0.08)',
                border: '1px solid rgba(226, 255, 109, 0.2)',
              }}
            >
              <Loader2 className="w-4 h-4 animate-spin" style={{ color: '#E2FF6D' }} />
              <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '13px', color: '#E2FF6D' }}>
                {statusMessage}
              </p>
            </div>
          )}

          {/* BH Found Banner */}
          {bhFound && !statusMessage && (
            <div
              className="w-full mb-4 p-3"
              style={{
                backgroundColor: 'rgba(226, 255, 109, 0.08)',
                border: '1px solid rgba(226, 255, 109, 0.2)',
              }}
            >
              <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '13px', color: '#E2FF6D' }}>
                ✓ NCTR account linked successfully
              </p>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div
              className="w-full mb-4 p-3 flex items-start gap-2"
              style={{
                backgroundColor: 'rgba(220, 38, 38, 0.08)',
                border: '1px solid rgba(220, 38, 38, 0.3)',
              }}
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: '#EF4444' }} />
              <div>
                <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '13px', color: '#EF4444' }}>
                  {error}
                </p>
                {notFound && (
                  <a
                    href="/join"
                    onClick={goToJoin}
                    className="inline-flex items-center gap-1 mt-2"
                    style={{
                      fontFamily: "'DM Sans', sans-serif",
                      fontSize: '13px',
                      color: '#E2FF6D',
                      textDecoration: 'underline',
                      textUnderlineOffset: '2px',
                    }}
                  >
                    Join the alliance
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Sign In Form */}
          <form onSubmit={handleSubmit} className="w-full space-y-4">
            <div className="space-y-2">
              <Label
                htmlFor="email"
                style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '13px', color: '#8A8A88', fontWeight: 500 }}
              >
                Email
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="Enter your NCTR email"
                value={email}
                onChange={(e) => !isFromBH && setEmail(e.target.value)}
                readOnly={isFromBH}
                disabled={loading}
                required
                style={{
                  backgroundColor: isFromBH ? '#1E1E1E' : '#252525',
                  border: '1px solid #3A3A3A',
                  borderRadius: '0px',
                  color: isFromBH ? '#A0A0A0' : '#FFFFFF',
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: '14px',
                  cursor: isFromBH ? 'not-allowed' : undefined,
                }}
              />
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="password"
                style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '13px', color: '#8A8A88', fontWeight: 500 }}
              >
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  required
                  style={{
                    backgroundColor: '#252525',
                    border: '1px solid #3A3A3A',
                    borderRadius: '0px',
                    color: '#FFFFFF',
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: '14px',
                    paddingRight: '40px',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8A88] hover:text-white transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={loading}
              style={{
                backgroundColor: '#E2FF6D',
                color: '#131313',
                borderRadius: '0px',
                fontFamily: "'Barlow Condensed', sans-serif",
                fontWeight: 700,
                fontSize: '14px',
                letterSpacing: '0.06em',
                textTransform: 'uppercase' as const,
                height: '44px',
              }}
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Signing in...
                </span>
              ) : (
                'Sign in with your NCTR account'
              )}
            </Button>
          </form>

          {/* Divider */}
          <div className="w-full my-6 flex items-center gap-3">
            <div className="flex-1 h-px" style={{ backgroundColor: '#3A3A3A' }} />
            <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '12px', color: '#5A5A58' }}>
              NEW TO NCTR?
            </span>
            <div className="flex-1 h-px" style={{ backgroundColor: '#3A3A3A' }} />
          </div>

          {/* Join link */}
          <a
            href="/join"
            onClick={goToJoin}
            className="w-full flex items-center justify-center gap-2 py-3 transition-colors"
            style={{
              border: '1px solid #3A3A3A',
              borderRadius: '0px',
              fontFamily: "'Barlow Condensed', sans-serif",
              fontWeight: 700,
              fontSize: '13px',
              letterSpacing: '0.06em',
              textTransform: 'uppercase' as const,
              color: '#CCCCCC',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = '#E2FF6D';
              e.currentTarget.style.color = '#E2FF6D';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = '#3A3A3A';
              e.currentTarget.style.color = '#CCCCCC';
            }}
          >
            Don't have an account? Join the alliance
          </a>

          {/* Footer */}
          <p
            className="mt-6 text-center"
            style={{
              fontFamily: "'DM Sans', sans-serif",
              fontSize: '11px',
              color: '#5A5A58',
              lineHeight: 1.5,
            }}
          >
            Crescendo is part of the NCTR Alliance.
            <br />
            One account across all NCTR apps.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
