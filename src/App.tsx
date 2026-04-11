import { AuthProvider, useAuth } from './AuthContext';
import QuoteCalculator from './components/QuoteCalculator';
import LoginPage from './components/LoginPage';
import AdminDashboard from './components/AdminDashboard';
import ManufacturerDashboard from './components/ManufacturerDashboard';
import Suppliers from './components/Suppliers';
import { LogOut, Settings, Calculator, Shield, ShoppingBag, Image as ImageIcon } from 'lucide-react';
import { useState } from 'react';

function AppContent() {
  const { user, logout, currentManufacturer } = useAuth();
  const [view, setView] = useState<'quote' | 'ai' | 'suppliers' | 'settings'>('quote');

  if (!user) {
    return <LoginPage />;
  }

  if (user === 'admin') {
    return (
      <div className="min-h-screen bg-gray-50">
        <nav className="bg-white shadow-sm border-b px-6 py-3 flex justify-between items-center sticky top-0 z-50">
          <div className="flex items-center gap-2 font-bold text-blue-600">
            <Shield className="w-6 h-6" /> 超级管理员
          </div>
          <button onClick={logout} className="flex items-center gap-2 text-gray-600 hover:text-red-600 transition-colors">
            <LogOut className="w-5 h-5" /> 退出登录
          </button>
        </nav>
        <AdminDashboard />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm border-b px-6 py-2 flex justify-between items-center sticky top-0 z-50">
        <div className="flex items-center gap-4">
          {currentManufacturer?.logo ? (
            <img src={currentManufacturer.logo} alt="logo" className="h-10 object-contain" />
          ) : (
            <div className="font-bold text-blue-600 text-lg">{currentManufacturer?.name}</div>
          )}
        </div>

        <div className="flex items-center bg-gray-100 p-1.5 rounded-2xl shadow-inner border border-gray-200">
          <button 
            onClick={() => setView('quote')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-black text-sm transition-all duration-300 ${view === 'quote' ? 'bg-red-700 text-white shadow-xl scale-105' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200'}`}
          >
            <Calculator className="w-4 h-4" /> AI报价
          </button>
          <button 
            onClick={() => setView('ai')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-black text-sm transition-all duration-300 ${view === 'ai' ? 'bg-blue-600 text-white shadow-xl scale-105' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200'}`}
          >
            <ImageIcon className="w-4 h-4" /> AI效果图
          </button>
          <button 
            onClick={() => setView('suppliers')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-black text-sm transition-all duration-300 ${view === 'suppliers' ? 'bg-orange-600 text-white shadow-xl scale-105' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200'}`}
          >
            <ShoppingBag className="w-4 h-4" /> 广告耗材供应商
          </button>
          <button 
            onClick={() => setView('settings')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-black text-sm transition-all duration-300 ${view === 'settings' ? 'bg-gray-800 text-white shadow-xl scale-105' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200'}`}
          >
            <Settings className="w-4 h-4" /> 厂家配置
          </button>
        </div>

        <div className="flex items-center gap-4">
          <button onClick={logout} className="flex items-center gap-2 text-gray-400 hover:text-red-600 transition-colors p-2 rounded-full hover:bg-red-50">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </nav>

      <main className="pt-4 pb-6">
        {(view === 'quote' || view === 'ai') ? <QuoteCalculator activeTab={view} /> : view === 'suppliers' ? <Suppliers /> : <ManufacturerDashboard />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
