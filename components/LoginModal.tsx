import React, { useState } from 'react';
import { X, Mail, Lock, User as UserIcon } from 'lucide-react';
import * as authService from '../services/authService';
import { User } from '../types';
import { useAppStore } from '../store';


interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const GoogleIcon = () => (
    <svg viewBox="0 0 24 24" className="h-5 w-5 mr-3">
        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"></path>
        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"></path>
        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"></path>
        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"></path>
        <path d="M1 1h22v22H1z" fill="none"></path>
    </svg>
);


export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose }) => {
  const { setUser } = useAppStore();
  const [isLoginView, setIsLoginView] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const authFunction = isLoginView
        ? () => authService.login(email, password)
        : () => authService.signup(username, email, password);
      
      const user = await authFunction();
      // The onAuthStateChanged listener in App.tsx will handle the rest
      onClose();

    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
        await authService.loginWithGoogle();
        // The onAuthStateChanged listener in App.tsx will handle the rest
        onClose();
    } catch (err: any) {
        setError(err.message || 'Google login failed.');
    }
  };
  
  const resetForm = () => {
    setEmail('');
    setPassword('');
    setUsername('');
    setError('');
  };

  const toggleView = () => {
    setIsLoginView(!isLoginView);
    resetForm();
  };

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      <div
        className="bg-background rounded-lg shadow-xl w-full max-w-sm"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-6 relative">
          <button onClick={onClose} className="absolute top-4 right-4 text-text-secondary hover:text-text-primary" aria-label="Close modal">
            <X className="h-5 w-5" />
          </button>

          <h2 id="login-modal-title" className="text-2xl font-bold text-center text-text-primary mb-2">
            {isLoginView ? 'Welcome Back' : 'Create Account'}
          </h2>
          <p className="text-center text-sm text-text-secondary mb-6">
            {isLoginView ? "Sign in to continue" : "Get started with a new account"}
          </p>

          <form onSubmit={handleAuth} className="space-y-4">
            {!isLoginView && (
                 <div className="relative">
                    <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary" />
                    <input
                        type="text"
                        placeholder="Username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                        className="w-full pl-10 pr-4 py-2 border border-border rounded-md bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                </div>
            )}
            <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary" />
                <input
                    type="email"
                    placeholder="Email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full pl-10 pr-4 py-2 border border-border rounded-md bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
                />
            </div>
             <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary" />
                <input
                    type="password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full pl-10 pr-4 py-2 border border-border rounded-md bg-card text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
                />
            </div>

            {error && <p className="text-sm text-red-500 text-center">{error}</p>}
            
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-md text-white bg-accent hover:bg-accent-hover disabled:bg-accent/50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent"
            >
              {isLoading ? 'Processing...' : (isLoginView ? 'Login' : 'Create Account')}
            </button>
          </form>

          <div className="flex items-center my-6">
            <div className="flex-grow border-t border-border"></div>
            <span className="flex-shrink mx-4 text-sm text-text-secondary">OR</span>
            <div className="flex-grow border-t border-border"></div>
          </div>
          
           <button
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center py-2.5 px-4 text-sm font-medium rounded-md text-text-primary bg-background hover:bg-interactive-hover border border-border focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-accent"
          >
            <GoogleIcon />
            Sign in with Google
          </button>
          
          <p className="mt-6 text-center text-sm text-text-secondary">
            {isLoginView ? "Don't have an account?" : "Already have an account?"}
            <button onClick={toggleView} className="ml-1 font-semibold text-accent hover:underline">
              {isLoginView ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};