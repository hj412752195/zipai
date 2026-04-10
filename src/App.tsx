import { AuthProvider, useAuth } from './AuthContext';
import QuoteCalculator from './components/QuoteCalculator';
import LoginPage from './components/LoginPage';
import AdminDashboard from './components/AdminDashboard';
import ManufacturerDashboard from './components/ManufacturerDashboard';
import Suppliers from './components/Suppliers';
import { LogOut, Settings, Calculator, Shield, ShoppingBag } from 'lucide-react';
import { useState } from 'react';

function AppContent() {
  const { user, logout, currentManufacturer } = useAuth();
  const [view, setView] = useState<'calculator' | 'settings' | 'suppliers'>('calculator');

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
      <nav className="bg-white shadow-sm border-b px-6 py-3 flex justify-between items-center sticky top-0 z-50">
        <div className="flex items-center gap-4">
          {currentManufacturer?.logo ? (
            <img src={currentManufacturer.logo} alt="logo" className="h-8 object-contain" />
          ) : (
            <div className="font-bold text-blue-600 text-lg">{currentManufacturer?.name}</div>
          )}
          <div className="h-6 w-px bg-gray-200 mx-2" />
          <div className="flex gap-1">
            <button 
              onClick={() => setView('calculator')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${view === 'calculator' ? 'bg-blue-50 text-blue-600 font-bold' : 'text-gray-600 hover:bg-gray-100'}`}
            >
              <Calculator className="w-5 h-5" /> AI 报价/效果图
            </button>
            <button 
              onClick={() => setView('suppliers')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${view === 'suppliers' ? 'bg-orange-50 text-orange-600 font-bold' : 'text-gray-600 hover:bg-gray-100'}`}
            >
              <ShoppingBag className="w-5 h-5" /> 广告耗材供应商
            </button>
            <button 
              onClick={() => setView('settings')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${view === 'settings' ? 'bg-blue-50 text-blue-600 font-bold' : 'text-gray-600 hover:bg-gray-100'}`}
            >
              <Settings className="w-5 h-5" /> 厂家配置
            </button>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500 hidden md:inline">欢迎, {currentManufacturer?.name}</span>
          <button onClick={logout} className="flex items-center gap-2 text-gray-600 hover:text-red-600 transition-colors">
            <LogOut className="w-5 h-5" /> 退出
          </button>
        </div>
      </nav>

      <main className="pt-2 pb-6">
        {view === 'calculator' ? <QuoteCalculator /> : view === 'suppliers' ? <Suppliers /> : <ManufacturerDashboard />}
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
