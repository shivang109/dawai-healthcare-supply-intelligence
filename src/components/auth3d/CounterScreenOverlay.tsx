import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  Building2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { UserAccount, UserRole } from '../../types/dawai';
import { Auth3DStage } from './Pharmacy3DCanvas';
import {
  loginWithFirebase,
  mapFirebaseError,
  registerWithFirebase,
  resetPasswordWithFirebase,
  resolveUserAccountFromFirebase,
} from '../../services/firebaseAuthService';

type DisplayMode = 'login' | 'signup' | 'forgot';

const SIGNUP_ROLES: UserRole[] = [
  'Hospital Administrator',
  'Pharmacy Manager',
  'Supply Chain Manager',
];

interface CounterScreenOverlayProps {
  stage: Auth3DStage;
  onAuthenticated: (user: UserAccount) => void;
}

/**
 * Interactive DAWAI Authentication Screen rendered directly inside the projected
 * physical 3D counter display glass. Uses solid/rgba surfaces (zero backdrop-blur)
 * to preserve smooth 60fps WebGL performance over the live animated 3D pharmacy.
 */
export const CounterScreenOverlay: React.FC<CounterScreenOverlayProps> = ({
  stage,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<DisplayMode>('login');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Signup fields (exact spec)
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [facilityName, setFacilityName] = useState('');
  const [role, setRole] = useState<UserRole>('Pharmacy Manager');

  // Forgot password field
  const [forgotEmail, setForgotEmail] = useState('');

  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  const switchMode = (next: DisplayMode) => {
    setMode(next);
    setFeedback(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const normalized = loginEmail.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setFeedback({ type: 'error', text: 'Enter a valid email address.' });
      return;
    }
    if (!loginPassword) {
      setFeedback({ type: 'error', text: 'Please enter your password.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const fbUser = await loginWithFirebase(normalized, loginPassword);
      const account = await resolveUserAccountFromFirebase(fbUser);
      setIsSubmitting(false);
      onAuthenticated(account);
    } catch (err: unknown) {
      setIsSubmitting(false);
      setFeedback({ type: 'error', text: mapFirebaseError(err) });
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (fullName.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!signupEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signupEmail.trim())) {
      setFeedback({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }
    if (signupPassword.length < 6) {
      setFeedback({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }
    if (signupPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    if (facilityName.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Please enter your healthcare facility name.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const account = await registerWithFirebase({
        fullName: fullName.trim(),
        email: signupEmail.trim().toLowerCase(),
        password: signupPassword,
        healthcareFacility: facilityName.trim(),
        requestedRole: role,
      });
      setIsSubmitting(false);
      onAuthenticated(account);
    } catch (err: unknown) {
      setIsSubmitting(false);
      setFeedback({ type: 'error', text: mapFirebaseError(err) });
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const normalized = forgotEmail.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setFeedback({ type: 'error', text: 'Enter the email address registered with DAWAI.' });
      return;
    }

    setIsSubmitting(true);
    try {
      await resetPasswordWithFirebase(normalized);
      setIsSubmitting(false);
      setFeedback({
        type: 'success',
        text: `Password reset email sent to ${normalized}. Check your inbox and return to Login.`,
      });
    } catch (err: unknown) {
      setIsSubmitting(false);
      setFeedback({ type: 'error', text: mapFirebaseError(err) });
    }
  };

  // Boot-up illumination animation inside the 3D monitor right before form becomes interactive
  if (stage === 'activating') {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="w-full h-full min-h-[340px] rounded-[10px] bg-[#F5F8F5] border border-[#4F7942]/45 shadow-[0_0_28px_rgba(0,127,255,0.22)] flex flex-col items-center justify-center p-6 text-center"
      >
        <div className="w-12 h-12 rounded-xl bg-[#4F7942] flex items-center justify-center shadow-sm">
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
            <path d="M13 6H19V13H26V19H19V26H13V19H6V13H13V6Z" fill="#FFFFFF" />
            <circle cx="16" cy="16" r="2.6" fill="#007FFF" />
          </svg>
        </div>
        <div className="mt-3 font-display text-xl font-extrabold tracking-[0.14em] text-[#171717]">
          DAWAI
        </div>
        <div className="mt-1 text-[11px] font-semibold tracking-[0.16em] text-[#4F7942]">
          PREDICT · PREVENT · PROTECT
        </div>
        <div className="mt-4 w-32 h-1 rounded-full bg-[#DCE6DC] overflow-hidden">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '100%' }}
            transition={{ duration: 0.75, ease: 'easeInOut' }}
            className="w-full h-full bg-gradient-to-r from-[#4F7942] to-[#007FFF]"
          />
        </div>
      </motion.div>
    );
  }

  if (stage !== 'ready') {
    return null;
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="relative w-full rounded-[10px] bg-[#FFFFFF] border-2 border-[#1F2A22] shadow-[0_0_0_1px_rgba(79,121,66,0.35),0_18px_42px_rgba(12,20,15,0.38)] overflow-hidden"
    >
      {/* Top Illuminated Brand Rim Inside Counter Display */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#4F7942] via-[#007FFF] to-[#4F7942]" />

      {/* Inner Display Content */}
      <div className="px-5 py-4 sm:px-6 sm:py-5 max-h-[82vh] overflow-y-auto">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-[#4F7942] flex items-center justify-center shrink-0">
            <svg width="16" height="16" viewBox="0 0 32 32" fill="none">
              <path d="M13 6H19V13H26V19H19V26H13V19H6V13H13V6Z" fill="#FFFFFF" />
              <circle cx="16" cy="16" r="2.5" fill="#007FFF" />
            </svg>
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-[#171717] leading-tight">
              {mode === 'login' && 'Welcome to DAWAI'}
              {mode === 'signup' && 'Create DAWAI Account'}
              {mode === 'forgot' && 'Reset Password'}
            </h1>
            <p className="text-[11px] text-[#718096]">
              {mode === 'login' && 'Your intelligent healthcare supply network starts here.'}
              {mode === 'signup' && 'Register your healthcare facility on the DAWAI network.'}
              {mode === 'forgot' && 'Send a Firebase password recovery link to your email.'}
            </p>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {feedback && (
            <motion.div
              key={feedback.text}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              role="alert"
              className={`mt-3 p-2.5 rounded-lg border text-xs leading-snug ${
                feedback.type === 'error'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                  : 'bg-[#EDF4EB] border-[#C5DFC0] text-[#2F4E27]'
              }`}
            >
              {feedback.text}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {mode === 'login' && (
            <motion.form
              key="login"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              onSubmit={handleLoginSubmit}
              className="mt-3.5 space-y-3"
              noValidate
            >
              <div>
                <label
                  htmlFor="dawai-3d-email"
                  className="block text-[11px] font-medium text-[#374151] mb-1"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className="w-3.5 h-3.5 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="dawai-3d-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="name@hospital.org"
                    className="w-full h-9 pl-8.5 pr-3 text-xs bg-[#F5F8F5] border border-[#CFDAD0] rounded-lg text-[#171717] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30 focus:border-[#4F7942] transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="dawai-3d-password"
                    className="text-[11px] font-medium text-[#374151]"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-[11px] font-medium text-[#007FFF] hover:text-[#0066CC] cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock
                    className="w-3.5 h-3.5 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="dawai-3d-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full h-9 pl-8.5 pr-9 text-xs bg-[#F5F8F5] border border-[#CFDAD0] rounded-lg text-[#171717] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30 focus:border-[#4F7942] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#718096] hover:text-[#171717] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.008 }}
                whileTap={{ scale: 0.99 }}
                type="submit"
                disabled={isSubmitting}
                className="w-full h-9 px-4 bg-[#4F7942] hover:bg-[#3B5D31] disabled:opacity-70 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <span>Login</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </>
                )}
              </motion.button>

              <div className="text-center text-[11px] text-[#718096]">
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-semibold text-[#007FFF] hover:underline cursor-pointer"
                >
                  Sign Up
                </button>
              </div>
            </motion.form>
          )}

          {mode === 'signup' && (
            <motion.form
              key="signup"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2 }}
              onSubmit={handleSignupSubmit}
              className="mt-3 space-y-2.5"
              noValidate
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="dawai-3d-fullname"
                    className="block text-[11px] font-medium text-[#374151] mb-0.5"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User
                      className="w-3.5 h-3.5 text-[#718096] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="dawai-3d-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Dr. Aarav Verma"
                      className="w-full h-8.5 pl-8 pr-2.5 text-xs bg-[#F5F8F5] border border-[#CFDAD0] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30 focus:border-[#4F7942]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="dawai-3d-regemail"
                    className="block text-[11px] font-medium text-[#374151] mb-0.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-3.5 h-3.5 text-[#718096] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="dawai-3d-regemail"
                      type="email"
                      required
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="aarav@hospital.in"
                      className="w-full h-8.5 pl-8 pr-2.5 text-xs bg-[#F5F8F5] border border-[#CFDAD0] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30 focus:border-[#4F7942]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="dawai-3d-regpass"
                    className="block text-[11px] font-medium text-[#374151] mb-0.5"
                  >
                    Password
                  </label>
                  <input
                    id="dawai-3d-regpass"
                    type="password"
                    required
                    minLength={6}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder="Min. 6 characters"
                    className="w-full h-8.5 px-2.5 text-xs bg-[#F5F8F5] border border-[#CFDAD0] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30 focus:border-[#4F7942]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="dawai-3d-regconfirm"
                    className="block text-[11px] font-medium text-[#374151] mb-0.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="dawai-3d-regconfirm"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full h-8.5 px-2.5 text-xs bg-[#F5F8F5] border border-[#CFDAD0] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30 focus:border-[#4F7942]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="dawai-3d-facility"
                  className="block text-[11px] font-medium text-[#374151] mb-0.5"
                >
                  Healthcare Facility Name
                </label>
                <div className="relative">
                  <Building2
                    className="w-3.5 h-3.5 text-[#718096] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="dawai-3d-facility"
                    type="text"
                    required
                    value={facilityName}
                    onChange={(e) => setFacilityName(e.target.value)}
                    placeholder="City General Hospital / DAWAI Pharmacy"
                    className="w-full h-8.5 pl-8 pr-2.5 text-xs bg-[#F5F8F5] border border-[#CFDAD0] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30 focus:border-[#4F7942]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="dawai-3d-role"
                  className="block text-[11px] font-medium text-[#374151] mb-0.5"
                >
                  Requested Role
                </label>
                <select
                  id="dawai-3d-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full h-8.5 px-2.5 text-xs bg-[#F5F8F5] border border-[#CFDAD0] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30 focus:border-[#4F7942]"
                >
                  {SIGNUP_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10px] text-[#718096]">
                  New accounts start with standard Pharmacy Manager access until elevated roles are verified by an administrator.
                </p>
              </div>

              <motion.button
                whileHover={{ scale: 1.008 }}
                whileTap={{ scale: 0.99 }}
                type="submit"
                disabled={isSubmitting}
                className="w-full h-9 px-4 bg-[#4F7942] hover:bg-[#3B5D31] disabled:opacity-70 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <>
                    <span>Create Account</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </>
                )}
              </motion.button>

              <div className="text-center text-[11px] text-[#718096]">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-[#007FFF] hover:underline cursor-pointer"
                >
                  Login
                </button>
              </div>
            </motion.form>
          )}

          {mode === 'forgot' && (
            <motion.form
              key="forgot"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              onSubmit={handleForgotSubmit}
              className="mt-4 space-y-3.5"
              noValidate
            >
              <div>
                <label
                  htmlFor="dawai-3d-forgot"
                  className="block text-[11px] font-medium text-[#374151] mb-1"
                >
                  Registered Email Address
                </label>
                <input
                  id="dawai-3d-forgot"
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="name@hospital.org"
                  className="w-full h-9 px-3 text-xs bg-[#F5F8F5] border border-[#CFDAD0] rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007FFF]/30 focus:border-[#007FFF]"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-9 px-4 bg-[#007FFF] hover:bg-[#0066CC] disabled:opacity-70 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Send Password Reset Email</span>
              </button>
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-xs font-semibold text-[#4F7942] hover:underline cursor-pointer"
                >
                  Return to Login
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};
