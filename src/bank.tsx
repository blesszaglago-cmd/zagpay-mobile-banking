import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BankData, User, Wallet } from './domain.ts';
import { clearData, loadData, saveData } from './storage.ts';

interface BankContextValue {
  data: BankData;
  user: User | undefined;
  wallet: Wallet | undefined;
  update: (mutate: (data: BankData) => BankData) => BankData;
  signIn: (id: string) => void;
  signOut: () => void;
}
const BankContext = createContext<BankContextValue | null>(null);
export function useBank(): BankContextValue {
  const bank = useContext(BankContext);
  if (!bank) throw new Error('The app is still loading.');
  return bank;
}
export function BankProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<BankData>();
  const latest = useRef<BankData | undefined>(undefined);
  const [userId, setUserId] = useState(() => sessionStorage.getItem('zagpay-session'));
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    loadData().then(value => { if (active) { latest.current = value; setData(value); } }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'The demo could not load.'); });
    return () => { active = false; };
  }, []);
  function update(mutate: (current: BankData) => BankData) {
    if (!latest.current) throw new Error('The app is still loading.');
    const next = mutate(latest.current);
    try { saveData(next); } catch { throw new Error('This browser could not save your changes. Free some storage and try again.'); }
    latest.current = next;
    setData(next);
    return next;
  }
  function signIn(id: string) { sessionStorage.setItem('zagpay-session', id); setUserId(id); location.hash = 'home'; }
  function signOut() { sessionStorage.removeItem('zagpay-session'); setUserId(null); location.hash = ''; }
  if (error) return <div className="load-screen"><img src="./icon.svg" alt="Zagpay" width="64" /><h1>Let’s get you back in.</h1><p role="alert">{error}</p><button className="primary" onClick={() => { clearData(); location.reload(); }}>Reset demo data</button></div>;
  if (!data) return <div className="load-screen" role="status"><img src="./icon.svg" alt="Zagpay" width="64" /><h1>Zagpay</h1><span className="spinner" /><p>Getting your pocket ready…</p></div>;
  const user = data.users.find(u => u.id === userId);
  return <BankContext.Provider value={{ data, user, wallet: user ? data.wallets[user.id] : undefined, update, signIn, signOut }}>{children}</BankContext.Provider>;
}
