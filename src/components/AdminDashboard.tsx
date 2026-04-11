import React, { useState } from 'react';
import { storageService } from '../lib/storage';
import { Manufacturer } from '../types';
import { UserPlus, Trash2, Edit2, CheckCircle, XCircle, LogOut, Settings, RefreshCw } from 'lucide-react';
import ManufacturerEditor from './ManufacturerEditor';

export default function AdminDashboard() {
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>(storageService.getManufacturers());
  const [isAdding, setIsAdding] = useState(false);
  const [editingM, setEditingM] = useState<Manufacturer | null>(null);
  const [deletingM, setDeletingM] = useState<string | null>(null);
  const [newM, setNewM] = useState<Partial<Manufacturer>>({
    username: '',
    password: '',
    name: '',
    status: 'active'
  });

  const handleAdd = () => {
    if (!newM.username || !newM.password || !newM.name) return alert('请填写完整信息');
    
    // 查找 admin 用户作为模板
    const adminTemplate = manufacturers.find(m => m.username === 'admin');
    
    // 深拷贝产品和二维码，避免引用同一个对象导致修改互相影响
    const copiedProducts = adminTemplate?.products ? JSON.parse(JSON.stringify(adminTemplate.products)) : [];
    const copiedQrcodes = adminTemplate?.qrcodes ? JSON.parse(JSON.stringify(adminTemplate.qrcodes)) : [];

    const manufacturer: Manufacturer = {
      id: 'm' + Date.now(),
      username: newM.username!,
      password: newM.password!,
      name: newM.name!,
      status: 'active',
      apiUrl: newM.apiUrl || adminTemplate?.apiUrl || 'https://www.vivaapi.cn/v1/chat/completions',
      apiKey: newM.apiKey || adminTemplate?.apiKey || '',
      logo: adminTemplate?.logo || '',
      address: adminTemplate?.address || '',
      phone: adminTemplate?.phone || '',
      qrcodes: copiedQrcodes,
      products: copiedProducts
    };
    storageService.saveManufacturer(manufacturer);
    setManufacturers(storageService.getManufacturers());
    setIsAdding(false);
    setNewM({ username: '', password: '', name: '', status: 'active' });
  };

  const handleEditSave = (updatedM: Manufacturer) => {
    storageService.saveManufacturer(updatedM);
    setManufacturers(storageService.getManufacturers());
    setEditingM(null);
  };

  const toggleStatus = (m: Manufacturer) => {
    const updated = { ...m, status: m.status === 'active' ? 'disabled' : 'active' as any };
    storageService.saveManufacturer(updated);
    setManufacturers(storageService.getManufacturers());
  };

  const handleDelete = (id: string) => {
    setDeletingM(id);
  };

  const confirmDelete = () => {
    if (deletingM) {
      storageService.deleteManufacturer(deletingM);
      setManufacturers(storageService.getManufacturers());
      setDeletingM(null);
    }
  };

  const exportCode = () => {
    const data = storageService.getManufacturers();
    const code = `import { Manufacturer } from '../types';\n\nexport const manufacturers: Manufacturer[] = ${JSON.stringify(data, null, 2)};\n`;
    const blob = new Blob([code], { type: 'text/typescript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `manufacturersData.ts`;
    a.click();
  };

  const handleResetData = () => {
    if (window.confirm('确定要重置所有数据吗？这将清除你目前在界面上做的所有修改，并重新加载代码中的默认配置。')) {
      localStorage.removeItem('ad_ai_system_data');
      window.location.reload();
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Settings className="w-6 h-6" /> 超级管理员后台
        </h1>
        <div className="flex gap-2">
          <button 
            onClick={handleResetData}
            className="bg-orange-100 text-orange-700 px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-orange-200 transition-colors"
            title="当 Vercel 或本地显示旧数据时，点击此按钮强制刷新"
          >
            <RefreshCw className="w-4 h-4" /> 重置数据
          </button>
          <button 
            onClick={exportCode}
            className="bg-blue-100 text-blue-700 px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-200 transition-colors"
          >
            <LogOut className="w-4 h-4 rotate-180" /> 导出代码 (TS)
          </button>
          <button 
            onClick={() => setIsAdding(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 transition-colors"
          >
            <UserPlus className="w-5 h-5" /> 新增厂家
          </button>
        </div>
      </div>

      <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-8 rounded-r-lg">
        <div className="flex">
          <div className="ml-3">
            <h3 className="text-sm font-medium text-yellow-800">开发者工作流说明</h3>
            <div className="mt-2 text-sm text-yellow-700">
              <p>
                由于目前系统没有后端数据库，所有厂家的配置信息保存在浏览器的本地缓存中。为了让所有用户都能看到最新的厂家列表，请按照以下步骤操作：
              </p>
              <ol className="list-decimal ml-5 mt-1 space-y-1">
                <li>在此页面添加、编辑或删除厂家信息。</li>
                <li>点击右上角的 <strong>导出代码 (TS)</strong> 按钮，下载 <code>manufacturersData.ts</code> 文件。</li>
                <li>在 Google AI Studio 中，将下载的文件内容替换到 <code>src/data/manufacturersData.ts</code> 中。</li>
                <li>重新编译部署，所有用户即可看到最新的厂家配置。</li>
              </ol>
            </div>
          </div>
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
            <input
              placeholder="API 地址"
              className="border p-2 rounded"
              value={newM.apiUrl}
              onChange={e => setNewM({...newM, apiUrl: e.target.value})}
            />
            <input
              placeholder="API Key"
              type="password"
              className="border p-2 rounded"
              value={newM.apiKey}
              onChange={e => setNewM({...newM, apiKey: e.target.value})}
            />
          </div>
          <div className="mt-4 flex gap-2">
            <button onClick={handleAdd} className="bg-green-600 text-white px-4 py-2 rounded">确认添加</button>
            <button onClick={() => setIsAdding(false)} className="bg-gray-200 px-4 py-2 rounded">取消</button>
          </div>
        </div>
      )}

      {editingM && (
        <ManufacturerEditor
          manufacturer={editingM}
          onSave={handleEditSave}
          onCancel={() => setEditingM(null)}
        />
      )}

      {deletingM && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-xl shadow-lg max-w-sm w-full mx-4">
            <h3 className="text-lg font-bold mb-4">确认删除</h3>
            <p className="text-gray-600 mb-6">确定要删除该厂家吗？此操作无法恢复。</p>
            <div className="flex justify-end gap-3">
              <button 
                onClick={() => setDeletingM(null)}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
              >
                取消
              </button>
              <button 
                onClick={confirmDelete}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                确认删除
              </button>
            </div>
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
                      onClick={() => setEditingM(m)}
                      className="text-blue-600 hover:text-blue-800"
                    >
                      <Edit2 className="w-5 h-5" />
                    </button>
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
