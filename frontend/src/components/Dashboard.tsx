import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, Play, Power, Shield, ShieldAlert, 
  Coins, Star, MapPin, Eye, Trash2, Globe, Clock, Flame,
  Wifi, WifiOff, PowerOff
} from 'lucide-react';
import { useSocket, type RobloxAccount } from '../hooks/useSocket';
import ParticleBackground from './ParticleBackground';

interface DashboardProps {
  token: string;
  onLogout: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ token, onLogout }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<RobloxAccount[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);

  // Socket.IO real-time handlers
  const handleAccountUpdate = useCallback((updatedAccount: RobloxAccount) => {
    setAccounts(prev => 
      prev.map(acc => acc.username === updatedAccount.username ? updatedAccount : acc)
    );
  }, []);

  const handleAccountNew = useCallback((newAccount: RobloxAccount) => {
    setAccounts(prev => {
      const exists = prev.find(a => a.username === newAccount.username);
      if (exists) {
        return prev.map(acc => acc.username === newAccount.username ? newAccount : acc);
      }
      return [newAccount, ...prev];
    });
  }, []);

  const handleAccountDelete = useCallback((data: { username: string }) => {
    setAccounts(prev => prev.filter(acc => acc.username !== data.username));
  }, []);

  useSocket({
    onAccountUpdate: handleAccountUpdate,
    onAccountNew: handleAccountNew,
    onAccountDelete: handleAccountDelete,
    onConnect: () => setSocketConnected(true),
    onDisconnect: () => setSocketConnected(false),
  });

  const fetchAccounts = async () => {
    try {
      const response = await fetch('/api/accounts', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.status === 401 || response.status === 403) {
        onLogout();
        return;
      }
      if (!response.ok) {
        throw new Error('Không thể tải danh sách tài khoản / Failed to fetch accounts');
      }
      const data = await response.json();
      setAccounts(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
    // Fallback polling every 30s (Socket.IO handles most updates)
    const interval = setInterval(fetchAccounts, 30000);
    return () => clearInterval(interval);
  }, [token]);

  const handleDelete = async (username: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`Bạn có chắc chắn muốn xóa dữ liệu tài khoản ${username}?`)) return;

    try {
      const response = await fetch(`/api/accounts/${username}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!response.ok) {
        throw new Error('Xóa thất bại');
      }
      setAccounts(accounts.filter(acc => acc.username !== username));
    } catch (err: any) {
      alert(err.message);
    }
  };

  const toggleLanguage = () => {
    i18n.changeLanguage(i18n.language === 'vi' ? 'en' : 'vi');
  };

  // Time ago helper
  const timeAgo = (dateStr: string) => {
    if (!dateStr) return '';
    const diff = Date.now() - new Date(dateStr).getTime();
    const seconds = Math.floor(diff / 1000);
    if (seconds < 60) return `${seconds}s trước`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} phút trước`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h trước`;
    const days = Math.floor(hours / 24);
    return `${days} ngày trước`;
  };

  // Stats summaries
  const totalBeli = accounts.reduce((sum, acc) => sum + acc.beli, 0);
  const totalFragments = accounts.reduce((sum, acc) => sum + acc.fragments, 0);
  const onlineCount = accounts.filter(acc => acc.isOnline).length;
  const offlineCount = accounts.length - onlineCount;

  const filteredAccounts = accounts.filter(acc => {
    const matchesSearch = 
      acc.username.toLowerCase().includes(search.toLowerCase()) || 
      (acc.displayName && acc.displayName.toLowerCase().includes(search.toLowerCase()));
    
    if (filter === 'online') return matchesSearch && acc.isOnline;
    if (filter === 'offline') return matchesSearch && !acc.isOnline;
    return matchesSearch;
  });

  // Animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.08 }
    }
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 20, scale: 0.95 },
    visible: { 
      opacity: 1, y: 0, scale: 1,
      transition: { type: 'spring' as const, stiffness: 100, damping: 15 }
    }
  };

  return (
    <div className="min-h-screen grid-bg py-8 px-4 sm:px-6 lg:px-8 relative">
      <ParticleBackground />
      
      <div className="relative z-10">
        {/* Header bar */}
        <header className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 mb-10 pb-6 border-b border-white/5">
          <div className="flex items-center gap-3">
            <motion.div 
              className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400"
              animate={{ boxShadow: ['0 0 20px rgba(99,102,241,0.1)', '0 0 40px rgba(99,102,241,0.3)', '0 0 20px rgba(99,102,241,0.1)'] }}
              transition={{ duration: 3, repeat: Infinity }}
            >
              <Shield className="w-7 h-7" />
            </motion.div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white uppercase">
                {t('dashboardTitle')}
              </h1>
              <p className="text-xs text-slate-400">
                Quản lý và giám sát tự động Blox Fruits
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Socket.IO status */}
            <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              socketConnected 
                ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                : 'bg-amber-500/10 border border-amber-500/20 text-amber-400'
            }`}>
              {socketConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {socketConnected ? 'Live' : 'Polling'}
            </div>

            <button 
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold glass-card border border-white/5 hover:bg-white/10 transition"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{i18n.language === 'vi' ? 'English' : 'Tiếng Việt'}</span>
            </button>
            
            <button 
              onClick={onLogout}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 transition"
            >
              <Power className="w-3.5 h-3.5" />
              <span>{t('logout')}</span>
            </button>
          </div>
        </header>

        <main className="max-w-7xl mx-auto">
          {/* Stats Grid */}
          <motion.section 
            className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8"
            initial="hidden"
            animate="visible"
            variants={containerVariants}
          >
            <motion.div variants={cardVariants} className="glass-panel p-5 rounded-xl border border-white/5 glow-indigo relative overflow-hidden">
              <div className="absolute right-3 top-3 opacity-10"><Clock className="w-12 h-12" /></div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{t('totalAccounts')}</p>
              <p className="text-3xl font-black text-white mt-1 stat-number">{accounts.length}</p>
            </motion.div>
            <motion.div variants={cardVariants} className="glass-panel p-5 rounded-xl border border-white/5 glow-emerald relative overflow-hidden">
              <div className="absolute right-3 top-3 opacity-15"><Play className="w-12 h-12 text-emerald-500" /></div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{t('activeAccounts')}</p>
              <p className="text-3xl font-black text-emerald-400 mt-1 stat-number">{onlineCount}</p>
            </motion.div>
            <motion.div variants={cardVariants} className="glass-panel p-5 rounded-xl border border-white/5 glow-rose relative overflow-hidden">
              <div className="absolute right-3 top-3 opacity-10"><PowerOff className="w-12 h-12 text-rose-500" /></div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{t('offline')}</p>
              <p className="text-3xl font-black text-rose-400 mt-1 stat-number">{offlineCount}</p>
            </motion.div>
            <motion.div variants={cardVariants} className="glass-panel p-5 rounded-xl border border-white/5 glow-amber relative overflow-hidden">
              <div className="absolute right-3 top-3 opacity-10"><Coins className="w-12 h-12 text-yellow-500" /></div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{t('totalBeli')}</p>
              <p className="text-3xl font-black text-yellow-400 mt-1 stat-number">{totalBeli.toLocaleString()}</p>
            </motion.div>
            <motion.div variants={cardVariants} className="glass-panel p-5 rounded-xl border border-white/5 glow-purple relative overflow-hidden col-span-2 lg:col-span-1">
              <div className="absolute right-3 top-3 opacity-10"><Star className="w-12 h-12 text-purple-500" /></div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{t('totalFragments')}</p>
              <p className="text-3xl font-black text-purple-400 mt-1 stat-number">{totalFragments.toLocaleString()}</p>
            </motion.div>
          </motion.section>

          {/* Filters and search */}
          <section className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
            <div className="relative w-full sm:max-w-md">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 pointer-events-none">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchAccount')}
                className="w-full pl-9 pr-4 py-2 rounded-lg text-sm glass-input text-white focus:outline-none"
              />
            </div>

            <div className="flex gap-2 w-full sm:w-auto">
              {(['all', 'online', 'offline'] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setFilter(status)}
                  className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold uppercase transition ${
                    filter === status 
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25' 
                      : 'glass-card border border-white/5 text-slate-400 hover:bg-white/5'
                  }`}
                >
                  {status === 'all' ? 'Tất cả' : status === 'online' ? t('online') : t('offline')}
                </button>
              ))}
            </div>
          </section>

          {/* Accounts Grid */}
          {loading ? (
            <div className="flex justify-center items-center py-20">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
            </div>
          ) : error ? (
            <div className="flex items-center gap-2 p-4 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-sm">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : filteredAccounts.length === 0 ? (
            <div className="glass-panel text-center py-16 px-4 rounded-xl border border-white/5 text-slate-400 text-sm">
              {t('noAccounts')}
            </div>
          ) : (
            <motion.div 
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
              variants={containerVariants}
              initial="hidden"
              animate="visible"
            >
              <AnimatePresence>
                {filteredAccounts.map((account) => (
                  <motion.div 
                    key={account.username}
                    variants={cardVariants}
                    layout
                    onClick={() => navigate(`/account/${account.username}`)}
                    className={`glass-panel rounded-xl p-5 border relative cursor-pointer group card-3d transition-all duration-300 ${
                      account.isOnline 
                        ? 'border-emerald-500/20 hover:border-emerald-500/40 hover:shadow-[0_0_40px_rgba(16,185,129,0.12)]'
                        : 'border-white/5 hover:border-indigo-500/25 hover:shadow-[0_0_40px_rgba(99,102,241,0.12)]'
                    }`}
                  >
                    {/* Status Indicator */}
                    <div className="absolute top-5 right-5 flex items-center gap-1.5">
                      <span className="relative flex h-2.5 w-2.5">
                        {account.isOnline && (
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        )}
                        <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${account.isOnline ? 'bg-emerald-400' : 'bg-slate-500'}`}></span>
                      </span>
                      <span className={`text-[10px] font-black uppercase tracking-wider ${account.isOnline ? 'text-emerald-400' : 'text-slate-400'}`}>
                        {account.isOnline ? t('online') : t('offline')}
                      </span>
                    </div>

                    <div className="mb-4">
                      <div className="flex items-center gap-3">
                        {/* Avatar */}
                        <div className="relative shrink-0">
                          <div className={`w-11 h-11 rounded-xl p-0.5 ${
                            account.isOnline 
                              ? 'bg-gradient-to-br from-emerald-400 via-cyan-500 to-indigo-500' 
                              : 'bg-gradient-to-br from-slate-500 via-slate-600 to-slate-700'
                          }`}>
                            <div className="w-full h-full bg-[#121420] rounded-[10px] flex items-center justify-center text-white text-sm font-black uppercase">
                              {(account.displayName || account.username).substring(0, 2)}
                            </div>
                          </div>
                        </div>
                        <div>
                          <h3 className="text-base font-extrabold text-white group-hover:text-indigo-400 transition-colors">
                            {account.displayName || account.username}
                          </h3>
                          <p className="text-[10px] text-slate-400">@{account.username} &bull; {timeAgo(account.lastUpdate)}</p>
                        </div>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-3 bg-white/[0.02] p-3 rounded-lg border border-white/5 mb-3 text-center">
                      <div>
                        <span className="block text-[10px] text-slate-400 font-bold uppercase">{t('level')}</span>
                        <span className="text-sm font-black text-white stat-number">{account.level}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400 font-bold uppercase">{t('beli')}</span>
                        <span className="text-sm font-black text-yellow-400 stat-number">
                          {account.beli >= 1000000 ? `${(account.beli / 1000000).toFixed(1)}M` : account.beli.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400 font-bold uppercase">{t('fragments')}</span>
                        <span className="text-sm font-black text-purple-400 stat-number">
                          {account.fragments >= 1000 ? `${(account.fragments / 1000).toFixed(1)}k` : account.fragments.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Visual Level Progress Bar */}
                    {(() => {
                      const progress = Math.min(100, Math.max(0, parseFloat(((account.level / 2550) * 100).toFixed(1))));
                      return (
                        <div className="mb-4">
                          <div className="flex justify-between items-center text-[10px] text-slate-400 mb-1">
                            <span>Tiến trình cày cấp:</span>
                            <span className="font-bold text-indigo-400">{progress}%</span>
                          </div>
                          <div className="w-full bg-white/5 rounded-full h-1.5 overflow-hidden border border-white/5">
                            <motion.div 
                              className="bg-gradient-to-r from-indigo-500 to-purple-600 h-full rounded-full"
                              initial={{ width: 0 }}
                              animate={{ width: `${progress}%` }}
                              transition={{ duration: 1.2, ease: 'easeOut' }}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    <div className="space-y-2 text-xs text-slate-300">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-slate-400">
                          <MapPin className="w-3.5 h-3.5" /> Map:
                        </span>
                        <span className="font-bold text-white">Sea {account.sea}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-slate-400">
                          <Flame className="w-3.5 h-3.5" /> {t('fruit')}:
                        </span>
                        <span className="font-bold text-indigo-300">{account.fruit}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-slate-400">
                          <Clock className="w-3.5 h-3.5" /> Treo:
                        </span>
                        <span className="font-bold text-slate-200">{account.onlineTime}</span>
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/5 flex items-center justify-between">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 text-[10px] font-bold">
                          ⚔️ {(account.swords || []).length} Kiếm
                        </span>
                        <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 text-[10px] font-bold">
                          🥋 {(account.fightingStyles || []).length} Võ
                        </span>
                        <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 text-[10px] font-bold">
                          🔫 {account.guns ? account.guns.length : 0} Súng
                        </span>
                      </div>

                      <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button 
                          onClick={(e) => handleDelete(account.username, e)}
                          className="p-1.5 rounded bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/25 transition"
                          title={t('deleteAccount')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <span className="p-1.5 rounded bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                          <Eye className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
};
export default Dashboard;
