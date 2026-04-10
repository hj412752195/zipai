import React, { useState } from 'react';
import { storageService } from '../lib/storage';
import { Manufacturer } from '../types';
import { UserPlus, Trash2, Edit2, CheckCircle, XCircle, LogOut, Settings } from 'lucide-react';
import { products as defaultProducts } from '../data/pricingData';

export default function AdminDashboard() {
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>(storageService.getManufacturers());
  const [isAdding, setIsAdding] = useState(false);
  const [newM, setNewM] = useState<Partial<Manufacturer>>({
    username: '',
    password: '',
    name: '',
    status: 'active'
  });

  const handleAdd = () => {
    if (!newM.username || !newM.password || !newM.name) return alert('请填写完整信息');
    const manufacturer: Manufacturer = {
      id: 'm' + Date.now(),
      username: newM.username!,
      password: newM.password!,
      name: newM.name!,
      products: defaultProducts, // Default products for new manufacturer
      status: 'active'
    };
    storageService.saveManufacturer(manufacturer);
    setManufacturers(storageService.getManufacturers());
    setIsAdding(false);
    setNewM({ username: '', password: '', name: '', status: 'active' });
  };

  const toggleStatus = (m: Manufacturer) => {
    const updated = { ...m, status: m.status === 'active' ? 'disabled' : 'active' as any };
    storageService.saveManufacturer(updated);
    setManufacturers(storageService.getManufacturers());
  };

  const handleDelete = (id: string) => {
    if (window.confirm('确定删除该厂家吗？数据将无法恢复')) {
      storageService.deleteManufacturer(id);
      setManufacturers(storageService.getManufacturers());
    }
  };

  const exportData = () => {
    const data = storageService.getData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad_ai_system_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  const importData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        if (data.manufacturers) {
          storageService.saveData(data);
          setManufacturers(storageService.getManufacturers());
          alert('数据导入成功');
        }
      } catch (err) {
        alert('导入失败，请检查文件格式');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Settings className="w-6 h-6" /> 超级管理员后台
        </h1>
        <div className="flex gap-2">
          <label className="bg-gray-100 text-gray-700 px-4 py-2 rounded-lg cursor-pointer hover:bg-gray-200 transition-colors flex items-center gap-2">
            <Edit2 className="w-4 h-4" /> 导入JSON
            <input type="file" className="hidden" accept=".json" onChange={importData} />
          </label>
          <button 
            onClick={exportData}
            className="bg-gray-100 text-gray-700 px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-gray-200 transition-colors"
          >
            <LogOut className="w-4 h-4 rotate-180" /> 导出JSON
          </button>
          <button 
            onClick={() => setIsAdding(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 transition-colors"
          >
            <UserPlus className="w-5 h-5" /> 新增厂家
          </button>
        </div>
      </div>

      {isAdding && (
        <div className="mb-8 bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h2 className="text-lg font-semibold mb-4">新增厂家账号</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              placeholder="厂家名称"
              className="border p-2 rounded"
              value={newM.name}
              onChange={e => setNewM({...newM, name: e.target.value})}
            />
            <input
              placeholder="登录用户名"
              className="border p-2 rounded"
              value={newM.username}
              onChange={e => setNewM({...newM, username: e.target.value})}
            />
            <input
              placeholder="登录密码"
              type="password"
              className="border p-2 rounded"
              value={newM.password}
              onChange={e => setNewM({...newM, password: e.target.value})}
            />
          </div>
          <div className="mt-4 flex gap-2">
            <button onClick={handleAdd} className="bg-green-600 text-white px-4 py-2 rounded">确认添加</button>
            <button onClick={() => setIsAdding(false)} className="bg-gray-200 px-4 py-2 rounded">取消</button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-200">
        <table className="w-full text-left">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="px-6 py-4 font-semibold">厂家名称</th>
              <th className="px-6 py-4 font-semibold">用户名</th>
              <th className="px-6 py-4 font-semibold">状态</th>
              <th className="px-6 py-4 font-semibold">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {manufacturers.map(m => (
              <tr key={m.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-6 py-4">{m.name}</td>
                <td className="px-6 py-4">{m.username}</td>
                <td className="px-6 py-4">
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${m.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {m.status === 'active' ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                    {m.status === 'active' ? '正常' : '禁用'}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <div className="flex gap-3">
                    <button 
                      onClick={() => toggleStatus(m)}
                      className={`text-sm ${m.status === 'active' ? 'text-orange-600' : 'text-green-600'} hover:underline`}
                    >
                      {m.status === 'active' ? '禁用' : '启用'}
                    </button>
                    <button 
                      onClick={() => handleDelete(m.id)}
                      className="text-red-600 hover:text-red-800"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
