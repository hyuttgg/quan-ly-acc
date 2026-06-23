import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, RefreshCw, Flame, Swords, 
  Image as ImageIcon, ListPlus, TrendingUp,
  User, Maximize2, X
} from 'lucide-react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, AreaChart, Area
} from 'recharts';
import { useSocket, type RobloxAccount, type LogEntry } from '../hooks/useSocket';

interface AccountDetailProps {
  token: string;
}

type TabType = 'info' | 'inventory' | 'fruit' | 'screenshot' | 'logs' | 'charts';
type ItemCategory = 'swords' | 'fighting' | 'guns' | 'accessories' | 'materials';

export const AccountDetail: React.FC<AccountDetailProps> = ({ token }) => {
  const { username } = useParams<{ username: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [account, setAccount] = useState<RobloxAccount | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<TabType>('info');
  const [itemCategory, setItemCategory] = useState<ItemCategory>('swords');
  const [screenshotZoom, setScreenshotZoom] = useState(false);

  // Socket.IO real-time
  const handleAccountUpdate = useCallback((updated: RobloxAccount) => {
    if (updated.username === username) {
      setAccount(updated);
    }
  }, [username]);

  const handleLogNew = useCallback((log: LogEntry) => {
    if (log.username === username) {
      setLogs(prev => [log, ...prev].slice(0, 100));
    }
  }, [username]);

  useSocket({
    onAccountUpdate: handleAccountUpdate,
    onAccountNew: handleAccountUpdate,
    onLogNew: handleLogNew,
  });

  // Mappers from game name to local image file name
  const swordImgMap: Record<string, string> = {
    "CDK": "Cursed_Dual_Katana.webp",
    "Cursed Dual Katana": "Cursed_Dual_Katana.webp",
    "Hallow Scythe": "Hallow_Scythe.webp",
    "Shark Anchor": "Shark_Anchor.webp",
    "Dark Blade": "Dark_Blade.webp",
    "Buddy Sword": "Buddy_Sword.webp",
    "Fox Lamp": "Fox_Lamp.webp",
    "Spikey Trident": "Spikey_Trident.webp",
    "Soul Cane": "Soul_Cane.webp",
    "Yama": "Yama.webp",
    "Tushita": "Tushita.webp",
    "Canvander": "Canvander.webp",
    "Saber": "Saber.webp",
    "Rengoku": "Rengoku.webp",
    "Midnight Blade": "Midnight_Blade.webp",
    "Bisento": "Bisento.webp",
    "True Triple Katana": "True_Triple_Katana.webp",
    "Triple Katana": "Triple_Katana.webp",
    "Dual Katana": "Dual_Katana.webp",
    "Katana": "Katana.webp"
  };

  const styleImgMap: Record<string, string> = {
    "Godhuman": "Godhuman.webp",
    "Sanguine Art": "Sanguine_Art.webp",
    "Electric Claw": "Electric_Claw.webp",
    "Dragon Talon": "Dragon_Talon.webp",
    "Sharkman Karate": "Sharkman_Karate.webp",
    "Death Step": "Death_Step.webp",
    "Superhuman": "Superhuman.webp",
    "Water Kung Fu": "Water_Kung_Fu.webp",
    "Electric": "Electric.webp",
    "Dragon Breath": "Dragon_Breath.webp",
    "Dark Step": "Dark_Step.webp",
    "Combat": "Combat.webp"
  };

  const gunImgMap: Record<string, string> = {
    "Soul Guitar": "Soul_Guitar.webp",
    "Acidum Rifle": "Acidum_Rifle.webp",
    "Kabucha": "Kabucha.webp",
    "Bazooka": "Bazooka.webp",
    "Bizarre Revolver": "Bizarre_Revolver.webp",
    "Cannon": "Cannon.webp"
  };

  const accImgMap: Record<string, string> = {
    "Dark Coat": "Dark_Coat.webp",
    "Pale Scarf": "Pale_Scarf.webp",
    "Valkyrie Helm": "Valkyrie_Helm.webp"
  };

  const materialImgMap: Record<string, string> = {
    "Conjured Cocoa": "Mystic_Droplet.webp",
    "Dragon Scale": "DragonScale.webp",
    "Fish Tail": "FishTail.webp",
    "Magma Ore": "Magma_Ore.webp",
    "Mystic Droplet": "Mystic_Droplet.webp"
  };

  const getItemImage = (category: string, name: string) => {
    let folder = '';
    let fileName = '';
    
    if (category === 'swords') {
      folder = 'kiếm';
      fileName = swordImgMap[name] || swordImgMap[name.trim()] || `${name.replace(/\s+/g, '_')}.webp`;
    } else if (category === 'fighting') {
      folder = 'võ';
      fileName = styleImgMap[name] || styleImgMap[name.trim()] || `${name.replace(/\s+/g, '_')}.webp`;
    } else if (category === 'accessories') {
      folder = 'phụ kiên';
      fileName = accImgMap[name] || accImgMap[name.trim()] || `${name.replace(/\s+/g, '_')}.webp`;
    } else if (category === 'guns') {
      folder = 'súng';
      fileName = gunImgMap[name] || gunImgMap[name.trim()] || `${name.replace(/\s+/g, '_')}.webp`;
    } else {
      folder = 'nguyên liệu võ godhuamn';
      fileName = materialImgMap[name] || materialImgMap[name.trim()] || `${name.replace(/\s+/g, '')}.webp`;
    }

    return `/images/${folder}/${encodeURIComponent(fileName)}`;
  };

  const fetchData = async () => {
    try {
      const accRes = await fetch(`/api/accounts/${username}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!accRes.ok) throw new Error('Không thể tải dữ liệu tài khoản');
      const accData = await accRes.json();
      setAccount(accData);

      const logRes = await fetch(`/api/accounts/${username}/logs`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!logRes.ok) throw new Error('Không thể tải lịch sử nhật ký');
      const logData = await logRes.json();
      setLogs(logData);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Fallback polling every 30s (Socket.IO handles real-time)
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [username, token]);

  if (loading) {
    return (
      <div className="min-h-screen flex justify-center items-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  if (error || !account) {
    return (
      <div className="min-h-screen grid-bg flex flex-col justify-center items-center p-4">
        <div className="glass-panel p-6 rounded-xl border border-rose-500/20 max-w-md text-center">
          <p className="text-rose-400 font-bold mb-4">{error || 'Không tìm thấy tài khoản'}</p>
          <button onClick={() => navigate('/')} className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm mx-auto font-bold">
            <ArrowLeft className="w-4 h-4" /> Quay lại
          </button>
        </div>
      </div>
    );
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return 'N/A';
    const d = new Date(dateStr);
    return d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const tabs: { key: TabType; label: string; icon: React.ReactNode }[] = [
    { key: 'info', label: 'Thông Tin', icon: <User className="w-4 h-4" /> },
    { key: 'inventory', label: 'Kho Đồ', icon: <Swords className="w-4 h-4" /> },
    { key: 'fruit', label: 'Trái Ác Quỷ', icon: <Flame className="w-4 h-4" /> },
    { key: 'screenshot', label: 'Ảnh Treo', icon: <ImageIcon className="w-4 h-4" /> },
    { key: 'logs', label: 'Nhật Ký', icon: <ListPlus className="w-4 h-4" /> },
    { key: 'charts', label: 'Biểu Đồ', icon: <TrendingUp className="w-4 h-4" /> },
  ];

  const itemVariants = {
    hidden: { opacity: 0, scale: 0.8 },
    visible: { opacity: 1, scale: 1 },
  };

  const logTypeColors: Record<string, string> = {
    level: 'text-emerald-400 bg-emerald-500/10',
    item: 'text-indigo-400 bg-indigo-500/10',
    status: 'text-amber-400 bg-amber-500/10',
    error: 'text-rose-400 bg-rose-500/10',
    general: 'text-slate-400 bg-slate-500/10',
  };

  return (
    <div className="min-h-screen grid-bg py-8 px-4 sm:px-6 lg:px-8 text-slate-300">
      <div className="max-w-7xl mx-auto">
        
        {/* Back navigation */}
        <button 
          onClick={() => navigate('/')}
          className="flex items-center gap-1.5 mb-6 text-sm font-bold text-slate-400 hover:text-white transition"
        >
          <ArrowLeft className="w-4 h-4" /> {t('backToDashboard')}
        </button>

        {/* Profile Card Summary */}
        <motion.section 
          className="glass-panel rounded-2xl p-6 border border-white/5 glow-indigo mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative overflow-hidden"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="absolute right-0 top-0 w-96 h-96 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none"></div>

          <div className="flex items-center gap-4.5">
            <div className="relative">
              <div className={`w-16 h-16 rounded-2xl p-0.5 shadow-lg ${
                account.isOnline 
                  ? 'bg-gradient-to-br from-emerald-400 via-cyan-500 to-indigo-500'
                  : 'bg-gradient-to-br from-indigo-500 via-purple-500 to-rose-500'
              }`}>
                <div className="w-full h-full bg-[#121420] rounded-2xl flex items-center justify-center text-white text-xl font-black uppercase">
                  {account.displayName ? account.displayName.substring(0, 2) : account.username.substring(0, 2)}
                </div>
              </div>
              <span className={`w-3.5 h-3.5 rounded-full border-2 border-[#0e1017] absolute -bottom-0.5 -right-0.5 ${account.isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`}></span>
            </div>

            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-2xl font-black text-white">{account.displayName || account.username}</h2>
                <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${account.isOnline ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-slate-500/10 text-slate-400 border border-white/5'}`}>
                  {account.isOnline ? t('online') : t('offline')}
                </span>
              </div>
              <p className="text-xs text-slate-400">@{account.username} &bull; Sea {account.sea} &bull; {account.race}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 w-full md:w-auto">
            <div className="glass-card px-4 py-2.5 rounded-xl border border-white/5 text-center">
              <span className="block text-[10px] text-slate-400 font-bold uppercase">{t('level')}</span>
              <span className="text-lg font-black text-white stat-number">{account.level} / 2550</span>
            </div>
            <div className="glass-card px-4 py-2.5 rounded-xl border border-white/5 text-center">
              <span className="block text-[10px] text-slate-400 font-bold uppercase">{t('beli')}</span>
              <span className="text-lg font-black text-yellow-400 stat-number">{account.beli.toLocaleString()}</span>
            </div>
            <div className="glass-card px-4 py-2.5 rounded-xl border border-white/5 text-center">
              <span className="block text-[10px] text-slate-400 font-bold uppercase">{t('fragments')}</span>
              <span className="text-lg font-black text-purple-400 stat-number">{account.fragments.toLocaleString()}</span>
            </div>
            <div className="glass-card px-4 py-2.5 rounded-xl border border-white/5 text-center">
              <span className="block text-[10px] text-slate-400 font-bold uppercase">{t('onlineTime')}</span>
              <span className="text-lg font-black text-indigo-400">{account.onlineTime}</span>
            </div>
          </div>
        </motion.section>

        {/* Level Farming Progress Bar */}
        {(() => {
          const progressPercent = Math.min(100, Math.max(0, parseFloat(((account.level / 2550) * 100).toFixed(1))));
          return (
            <div className="glass-panel rounded-2xl p-5 border border-white/5 glow-indigo mb-8">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  📈 {t('farmingProgress')} &bull; Mục tiêu: Level 2550
                </span>
                <span className="text-xs font-black text-indigo-400">{progressPercent}%</span>
              </div>
              <div className="w-full bg-white/5 rounded-full h-3.5 border border-white/5 overflow-hidden p-0.5">
                <motion.div 
                  className="bg-gradient-to-r from-indigo-500 via-purple-500 to-rose-500 h-full rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ duration: 1.5, ease: 'easeOut' }}
                />
              </div>
              <div className="flex justify-between items-center mt-2 text-[10px] text-slate-400">
                <span>Khởi đầu (Lv. 1)</span>
                <span className="font-semibold text-slate-300">Đã hoàn thành {account.level} / 2550 cấp độ</span>
                <span>Tối đa (Lv. 2550)</span>
              </div>
            </div>
          );
        })()}

        {/* Tab navigation */}
        <nav className="flex border-b border-white/5 mb-8 gap-1 overflow-x-auto pb-px">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`pb-4 px-3 text-sm font-bold uppercase tracking-wider transition-all relative shrink-0 ${
                activeTab === tab.key ? 'text-indigo-400 font-black' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-1.5">{tab.icon} {tab.label}</span>
              {activeTab === tab.key && (
                <motion.span 
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-500 rounded-full"
                  layoutId="activeTab"
                />
              )}
            </button>
          ))}
        </nav>

        {/* Tab contents */}
        <section className="min-h-[400px]">
          <AnimatePresence mode="wait">
          
          {/* INFO TAB */}
          {activeTab === 'info' && (
            <motion.div
              key="info"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              {[
                { label: 'Username', value: account.username, color: 'text-white' },
                { label: 'Display Name', value: account.displayName || 'N/A', color: 'text-white' },
                { label: t('level'), value: `${account.level} / 2550`, color: 'text-indigo-400' },
                { label: t('beli'), value: account.beli.toLocaleString(), color: 'text-yellow-400' },
                { label: t('fragments'), value: account.fragments.toLocaleString(), color: 'text-purple-400' },
                { label: 'Race', value: account.race, color: 'text-cyan-400' },
                { label: t('sea'), value: `Sea ${account.sea}`, color: 'text-emerald-400' },
                { label: t('fruit'), value: account.fruit, color: 'text-rose-400' },
                { label: 'Mastery', value: account.mastery.toString(), color: 'text-amber-400' },
                { label: t('onlineTime'), value: account.onlineTime, color: 'text-indigo-300' },
                { label: t('lastUpdate'), value: formatDate(account.lastUpdate), color: 'text-slate-300' },
                { label: 'Trạng Thái', value: account.isOnline ? 'Đang Treo (Online)' : 'Ngoại Tuyến (Offline)', color: account.isOnline ? 'text-emerald-400' : 'text-slate-400' },
              ].map((item, i) => (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="glass-card rounded-xl border border-white/5 p-4 flex justify-between items-center"
                >
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{item.label}</span>
                  <span className={`text-sm font-extrabold ${item.color}`}>{item.value}</span>
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* INVENTORY TAB */}
          {activeTab === 'inventory' && (
            <motion.div
              key="inventory"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Category sub-navigation */}
              <div className="flex gap-2 border-b border-white/5 pb-4 flex-wrap">
                {(['swords', 'fighting', 'guns', 'accessories', 'materials'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setItemCategory(cat)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase transition ${
                      itemCategory === cat 
                        ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30' 
                        : 'glass-card border border-white/5 text-slate-400 hover:bg-white/5'
                    }`}
                  >
                    {cat === 'swords' ? `⚔️ Kiếm (${(account.swords || []).length})` : 
                     cat === 'fighting' ? `🥋 Võ Thuật (${(account.fightingStyles || []).length})` : 
                     cat === 'guns' ? `🔫 Súng (${(account.guns || []).length})` : 
                     cat === 'accessories' ? `💎 Phụ Kiện (${(account.accessories || []).length})` : 
                     `🧪 Nguyên Liệu (${(account.materials || []).length})`}
                  </button>
                ))}
              </div>

              {/* Items Grid */}
              <motion.div 
                className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4"
                variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
                initial="hidden"
                animate="visible"
              >
                {itemCategory === 'swords' && (account.swords || []).map((sword) => (
                  <motion.div key={sword} variants={itemVariants} className="glass-card rounded-xl border border-white/5 p-4 text-center glow-indigo relative overflow-hidden group card-3d">
                    <div className="w-full aspect-square flex items-center justify-center bg-white/[0.02] rounded-lg border border-white/5 p-2 mb-3">
                      <img src={getItemImage('swords', sword)} alt={sword} 
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                        className="max-h-full max-w-full object-contain group-hover:scale-110 transition-transform duration-300" />
                    </div>
                    <p className="text-xs font-extrabold text-white truncate" title={sword}>{sword}</p>
                    <span className="text-[9px] font-semibold text-indigo-300 uppercase tracking-widest mt-1 inline-block">SWORD</span>
                  </motion.div>
                ))}

                {itemCategory === 'fighting' && (account.fightingStyles || []).map((style) => (
                  <motion.div key={style} variants={itemVariants} className="glass-card rounded-xl border border-white/5 p-4 text-center glow-indigo relative overflow-hidden group card-3d">
                    <div className="w-full aspect-square flex items-center justify-center bg-white/[0.02] rounded-lg border border-white/5 p-2 mb-3">
                      <img src={getItemImage('fighting', style)} alt={style}
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                        className="max-h-full max-w-full object-contain group-hover:scale-110 transition-transform duration-300" />
                    </div>
                    <p className="text-xs font-extrabold text-white truncate" title={style}>{style}</p>
                    <span className="text-[9px] font-semibold text-purple-300 uppercase tracking-widest mt-1 inline-block">FIGHT STYLE</span>
                  </motion.div>
                ))}

                {itemCategory === 'guns' && (account.guns || []).map((gun) => (
                  <motion.div key={gun} variants={itemVariants} className="glass-card rounded-xl border border-white/5 p-4 text-center glow-indigo relative overflow-hidden group card-3d">
                    <div className="w-full aspect-square flex items-center justify-center bg-white/[0.02] rounded-lg border border-white/5 p-2 mb-3">
                      <img src={getItemImage('guns', gun)} alt={gun}
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                        className="max-h-full max-w-full object-contain group-hover:scale-110 transition-transform duration-300" />
                    </div>
                    <p className="text-xs font-extrabold text-white truncate" title={gun}>{gun}</p>
                    <span className="text-[9px] font-semibold text-rose-300 uppercase tracking-widest mt-1 inline-block">GUN</span>
                  </motion.div>
                ))}

                {itemCategory === 'accessories' && (account.accessories || []).map((acc) => (
                  <motion.div key={acc} variants={itemVariants} className="glass-card rounded-xl border border-white/5 p-4 text-center glow-indigo relative overflow-hidden group card-3d">
                    <div className="w-full aspect-square flex items-center justify-center bg-white/[0.02] rounded-lg border border-white/5 p-2 mb-3">
                      <img src={getItemImage('accessories', acc)} alt={acc}
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                        className="max-h-full max-w-full object-contain group-hover:scale-110 transition-transform duration-300" />
                    </div>
                    <p className="text-xs font-extrabold text-white truncate" title={acc}>{acc}</p>
                    <span className="text-[9px] font-semibold text-pink-300 uppercase tracking-widest mt-1 inline-block">ACCESSORY</span>
                  </motion.div>
                ))}

                {itemCategory === 'materials' && (account.materials || []).map((mat) => (
                  <motion.div key={mat.name} variants={itemVariants} className="glass-card rounded-xl border border-white/5 p-4 text-center glow-indigo relative overflow-hidden group card-3d">
                    <div className="w-full aspect-square flex items-center justify-center bg-white/[0.02] rounded-lg border border-white/5 p-2 mb-3 relative">
                      <img src={getItemImage('materials', mat.name)} alt={mat.name}
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                        className="max-h-full max-w-full object-contain group-hover:scale-110 transition-transform duration-300" />
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 border border-white/10 text-[9px] font-black text-emerald-400">
                        x{mat.amount}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-white truncate" title={mat.name}>{mat.name}</p>
                    <span className="text-[9px] font-semibold text-emerald-300 uppercase tracking-widest mt-1 inline-block">MATERIAL</span>
                  </motion.div>
                ))}
              </motion.div>
            </motion.div>
          )}

          {/* FRUIT TAB */}
          {activeTab === 'fruit' && (
            <motion.div
              key="fruit"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-2xl mx-auto"
            >
              <div className="glass-panel p-8 rounded-2xl border border-white/5 text-center relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 via-purple-500/5 to-rose-500/5"></div>
                <div className="relative">
                  <motion.div 
                    className="w-28 h-28 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-indigo-500/20 via-purple-500/20 to-rose-500/20 border border-indigo-500/20 flex items-center justify-center text-6xl"
                    animate={{ 
                      boxShadow: ['0 0 30px rgba(99,102,241,0.1)', '0 0 60px rgba(99,102,241,0.2)', '0 0 30px rgba(99,102,241,0.1)'],
                      scale: [1, 1.05, 1]
                    }}
                    transition={{ duration: 3, repeat: Infinity }}
                  >
                    🍇
                  </motion.div>
                  <h3 className="text-3xl font-black text-white mb-2">{account.fruit}</h3>
                  <p className="text-slate-400 text-sm mb-6">Trái Ác Quỷ Đang Trang Bị</p>
                  
                  <div className="grid grid-cols-2 gap-4 max-w-sm mx-auto">
                    <div className="glass-card rounded-xl border border-white/5 p-4">
                      <span className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Mastery</span>
                      <span className="text-2xl font-black text-indigo-400 stat-number">{account.mastery}</span>
                    </div>
                    <div className="glass-card rounded-xl border border-white/5 p-4">
                      <span className="block text-[10px] text-slate-400 font-bold uppercase mb-1">Trạng Thái</span>
                      <span className={`text-sm font-black ${account.fruit !== 'None' ? 'text-emerald-400' : 'text-slate-400'}`}>
                        {account.fruit !== 'None' ? '✅ Đã Kích Hoạt' : '❌ Chưa Có'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* SCREENSHOT TAB */}
          {activeTab === 'screenshot' && (
            <motion.div
              key="screenshot"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="glass-panel p-6 rounded-xl border border-white/5 max-w-4xl mx-auto">
                <div className="flex justify-between items-center mb-4 pb-3 border-b border-white/5">
                  <div>
                    <h4 className="text-sm font-bold text-white">ẢNH TREO MÀN HÌNH MỚI NHẤT</h4>
                    <p className="text-[10px] text-slate-400">Cập nhật lúc: {formatDate(account.lastUpdate)}</p>
                  </div>
                  <button onClick={fetchData} className="flex items-center gap-1.5 px-3 py-1 bg-white/5 border border-white/5 text-xs text-slate-400 hover:text-white rounded transition">
                    <RefreshCw className="w-3.5 h-3.5" /> Làm mới
                  </button>
                </div>

                {account.screenshotUrl ? (
                  <div className="w-full overflow-hidden rounded-lg border border-white/10 shadow-2xl relative group bg-black cursor-pointer" onClick={() => setScreenshotZoom(true)}>
                    <img 
                      src={account.screenshotUrl} 
                      alt="Game Live Screen"
                      className="w-full h-auto max-h-[500px] object-contain mx-auto"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end justify-between p-4">
                      <p className="text-xs font-bold text-white">Chụp bởi Python Gateway từ emulator</p>
                      <Maximize2 className="w-5 h-5 text-white" />
                    </div>
                  </div>
                ) : (
                  <div className="py-20 text-center text-slate-400 text-sm">
                    Chưa có ảnh chụp màn hình nào được tải lên. Đảm bảo Python Gateway được cài đặt pyautogui và đang gửi file ảnh.
                  </div>
                )}
              </div>

              {/* Screenshot Zoom Modal */}
              <AnimatePresence>
                {screenshotZoom && account.screenshotUrl && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
                    onClick={() => setScreenshotZoom(false)}
                  >
                    <button className="absolute top-6 right-6 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition" onClick={() => setScreenshotZoom(false)}>
                      <X className="w-6 h-6" />
                    </button>
                    <motion.img
                      initial={{ scale: 0.8 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0.8 }}
                      src={account.screenshotUrl}
                      alt="Zoomed Screenshot"
                      className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* LOGS TAB */}
          {activeTab === 'logs' && (
            <motion.div
              key="logs"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="glass-panel rounded-xl border border-white/5 overflow-hidden">
                <div className="p-4 border-b border-white/5 flex justify-between items-center bg-white/[0.01]">
                  <h4 className="text-sm font-bold text-white uppercase tracking-wider">{t('liveLogs')}</h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400">
                    {logs.length} bản ghi
                  </span>
                </div>
                <div className="divide-y divide-white/5 max-h-[500px] overflow-y-auto">
                  {logs.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-sm">Chưa có nhật ký hoạt động nào.</div>
                  ) : (
                    logs.map((log, index) => (
                      <motion.div 
                        key={log._id || index} 
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.02 }}
                        className="p-4 flex items-start justify-between gap-4 hover:bg-white/[0.01] transition duration-150"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="mt-1 flex h-2 w-2 rounded-full bg-indigo-400 shrink-0"></span>
                          <div>
                            <p className="text-sm text-slate-200">{log.message}</p>
                            <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded mt-1 inline-block ${logTypeColors[log.type] || logTypeColors.general}`}>
                              {log.type}
                            </span>
                          </div>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0">
                          {new Date(log.timestamp).toLocaleTimeString('vi-VN')}
                        </span>
                      </motion.div>
                    ))
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* CHARTS TAB */}
          {activeTab === 'charts' && (
            <motion.div
              key="charts"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Level chart */}
                <div className="glass-panel p-5 rounded-xl border border-white/5">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Cấp Độ Theo Thời Gian</h4>
                  <div className="h-64 w-full">
                    {account.history.length < 2 ? (
                      <div className="h-full flex justify-center items-center text-xs text-slate-400">Đang thu thập thêm dữ liệu để vẽ biểu đồ...</div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={account.history}>
                          <defs>
                            <linearGradient id="levelGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis 
                            dataKey="timestamp" 
                            tickFormatter={(t) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                            stroke="#52525b"
                            tick={{ fontSize: 9 }}
                          />
                          <YAxis domain={['dataMin - 5', 'dataMax + 5']} stroke="#52525b" tick={{ fontSize: 9 }} />
                          <Tooltip 
                            contentStyle={{ background: '#121420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8 }}
                            labelStyle={{ fontSize: 10, color: '#94a3b8' }}
                            itemStyle={{ fontSize: 11, color: '#818cf8' }}
                            labelFormatter={(label) => formatDate(label)}
                          />
                          <Area type="monotone" dataKey="level" stroke="#6366f1" strokeWidth={3} fill="url(#levelGradient)" dot={false} />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {/* Currency chart */}
                <div className="glass-panel p-5 rounded-xl border border-white/5">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Tài Sản (Beli & Fragments)</h4>
                  <div className="h-64 w-full">
                    {account.history.length < 2 ? (
                      <div className="h-full flex justify-center items-center text-xs text-slate-400">Đang thu thập thêm dữ liệu để vẽ biểu đồ...</div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={account.history}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis 
                            dataKey="timestamp" 
                            tickFormatter={(t) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                            stroke="#52525b"
                            tick={{ fontSize: 9 }}
                          />
                          <YAxis yAxisId="left" stroke="#eab308" tick={{ fontSize: 9 }} />
                          <YAxis yAxisId="right" orientation="right" stroke="#a855f7" tick={{ fontSize: 9 }} />
                          <Tooltip 
                            contentStyle={{ background: '#121420', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8 }}
                            labelStyle={{ fontSize: 10, color: '#94a3b8' }}
                            itemStyle={{ fontSize: 11 }}
                            labelFormatter={(label) => formatDate(label)}
                          />
                          <Line yAxisId="left" type="monotone" dataKey="beli" stroke="#eab308" strokeWidth={2} dot={false} name="Beli" />
                          <Line yAxisId="right" type="monotone" dataKey="fragments" stroke="#a855f7" strokeWidth={2} dot={false} name="Fragments" />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

              </div>
            </motion.div>
          )}

          </AnimatePresence>
        </section>

      </div>
    </div>
  );
};
export default AccountDetail;
