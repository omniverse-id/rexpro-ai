import { User } from '../types';

const JWT_KEY = 'jwt_token';
const USERS_KEY = 'users_db';

// Initialize with a default user for demonstration
const initializeUsers = () => {
  if (!localStorage.getItem(USERS_KEY)) {
    localStorage.setItem(USERS_KEY, JSON.stringify([]));
  }
};
initializeUsers();

const getUsers = (): (User & { passwordHash: string })[] => {
  return JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
};

const saveUsers = (users: (User & { passwordHash: string })[]) => {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
};

// Mock password hashing
const hashPassword = (password: string) => `hashed_${password}`;

// Mock JWT creation
const createToken = (user: User): string => {
  const payload = {
    sub: user.id,
    username: user.username,
    email: user.email,
    provider: user.provider,
    iat: Math.floor(Date.now() / 1000),
  };
  return btoa(JSON.stringify(payload));
};

const parseToken = (token: string): User | null => {
  try {
    const payload = JSON.parse(atob(token));
    return {
      id: payload.sub,
      username: payload.username,
      email: payload.email,
      provider: payload.provider || 'email',
    };
  } catch (error) {
    console.error('Failed to parse token', error);
    return null;
  }
};

export const signup = (username: string, email: string, password: string): { user: User; token: string } => {
  const users = getUsers();
  if (users.some(u => u.email === email)) {
    throw new Error('User with this email already exists.');
  }

  const newUser: User = {
    id: `user_${Date.now()}`,
    username,
    email,
    provider: 'email',
  };

  const newUserWithPassword = {
    ...newUser,
    passwordHash: hashPassword(password),
  };
  
  saveUsers([...users, newUserWithPassword]);

  const token = createToken(newUser);
  localStorage.setItem(JWT_KEY, token);

  return { user: newUser, token };
};

export const login = (email: string, password: string): { user: User; token: string } => {
  const users = getUsers();
  const user = users.find(u => u.email === email);

  if (!user || user.passwordHash !== hashPassword(password)) {
    throw new Error('Invalid email or password.');
  }
  
  const userProfile: User = { id: user.id, username: user.username, email: user.email, provider: 'email' };
  const token = createToken(userProfile);
  localStorage.setItem(JWT_KEY, token);

  return { user: userProfile, token };
};

/**
 * Simulates a Google login.
 * In a real application, this would involve a proper OAuth 2.0 flow with a backend.
 */
export const loginWithGoogle = (): { user: User; token: string } => {
    const users = getUsers();
    const googleEmail = 'google.user@example.com';
    let googleUser = users.find(u => u.email === googleEmail);

    if (!googleUser) {
        const newUser: User = {
            id: `user_${Date.now()}`,
            username: 'Google User',
            email: googleEmail,
            provider: 'google',
        };
        const newUserWithPassword = { ...newUser, passwordHash: hashPassword(`google_${Date.now()}`) };
        saveUsers([...users, newUserWithPassword]);
        googleUser = newUserWithPassword;
    }

    const userProfile: User = { id: googleUser.id, username: googleUser.username, email: googleUser.email, provider: 'google' };
    const token = createToken(userProfile);
    localStorage.setItem(JWT_KEY, token);

    return { user: userProfile, token };
};

export const logout = () => {
  localStorage.removeItem(JWT_KEY);
};

export const getCurrentUser = (): User | null => {
  const token = localStorage.getItem(JWT_KEY);
  if (!token) {
    return null;
  }
  return parseToken(token);
};
