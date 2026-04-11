import React, { useState } from 'react';
import { useAuth } from '../AuthContext';
import { Product, Addon, PriceBracket } from '../types';
import { Save, Plus, Trash2, ChevronDown, ChevronUp, Image as ImageIcon } from 'lucide-react';

export default function ManufacturerDashboard() {
  const { currentManufacturer, updateManufacturer } = useAuth();
  const [m, setM] = useState(currentManufacturer!);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  const handleSave = () => {
    updateManufacturer(m);
    alert('配置已保存');
  };

  const updateProduct = (productId: string, updates: Partial<Product>) => {
    setM({
      ...m,
      products: m.products.map(p => p.id === productId ? { ...p, ...updates } : p)
    });
  };

  const addBracket = (productId: string) => {
    const product = m.products.find(p => p.id === productId)!;
    const newBrackets: PriceBracket[] = [...product.brackets, { range: [0, 0], priceCn: 0, priceEn: 0, unit: 'cm' }];
    updateProduct(productId, { brackets: newBrackets });
  };

  const removeBracket = (productId: string, index: number) => {
    const product = m.products.find(p => p.id === productId)!;
    const newBrackets = product.brackets.filter((_, i) => i !== index);
    updateProduct(productId, { brackets: newBrackets });
  };

  const addAddon = (productId: string) => {
    const product = m.products.find(p => p.id === productId)!;
    const newAddons: Addon[] = [...product.addons, { name: '新项目', price: 0, unit: 'cm' }];
    updateProduct(productId, { addons: newAddons });
  };

  const removeAddon = (productId: string, index: number) => {
    const product = m.products.find(p => p.id === productId)!;
    const newAddons = product.addons.filter((_, i) => i !== index);
    updateProduct(productId, { addons: newAddons });
  };

  const addQRCode = () => {
    setM({
      ...m,
      qrcodes: [...(m.qrcodes || []), { url: '', label: '微信二维码' }]
    });
  };

  const removeQRCode = (index: number) => {
    setM({
      ...m,
      qrcodes: (m.qrcodes || []).filter((_, i) => i !== index)
    });
  };

  const updateQRCode = (index: number, updates: Partial<{url: string, label: string}>) => {
    setM({
      ...m,
      qrcodes: (m.qrcodes || []).map((q, i) => i === index ? { ...q, ...updates } : q)
    });
  };

  return (
    <div className="p-6 max-w-5xl mx-auto pb-20">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold">厂家自定义配置</h1>
        <button 
          onClick={handleSave}
          className="bg-green-600 text-white px-6 py-2 rounded-lg flex items-center gap-2 hover:bg-green-700 transition-colors shadow-lg shadow-green-100"
        >
          <Save className="w-5 h-5" /> 保存所有更改
        </button>
      </div>

      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 mb-8">
        <h2 className="text-lg font-semibold mb-4">基本信息</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">厂家名称</label>
            <input 
              className="w-full border p-2 rounded-lg"
              value={m.name}
              onChange={e => setM({...m, name: e.target.value})}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">LOGO URL</label>
            <div className="flex gap-2">
              <input 
                className="flex-1 border p-2 rounded-lg"
                value={m.logo || ''}
                onChange={e => setM({...m, logo: e.target.value})}
                placeholder="https://..."
              />
              {m.logo && <img src={m.logo} className="w-10 h-10 object-contain border rounded" alt="logo" />}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">联系地址</label>
            <input 
              className="w-full border p-2 rounded-lg"
              value={m.address || ''}
              onChange={e => setM({...m, address: e.target.value})}
              placeholder="例如：重庆市沙坪坝区..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">联系电话</label>
            <input 
              className="w-full border p-2 rounded-lg"
              value={m.phone || ''}
              onChange={e => setM({...m, phone: e.target.value})}
              placeholder="例如：13002368038"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">API 地址</label>
            <input 
              className="w-full border p-2 rounded-lg"
              value={m.apiUrl || ''}
              onChange={e => setM({...m, apiUrl: e.target.value})}
              placeholder="https://..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">API 密钥 (Key)</label>
            <input 
              type="password"
              className="w-full border p-2 rounded-lg"
              value={m.apiKey || ''}
              onChange={e => setM({...m, apiKey: e.target.value})}
              placeholder="sk-..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">修改登录密码</label>
            <input 
              type="password"
              className="w-full border p-2 rounded-lg"
              value={m.password || ''}
              onChange={e => setM({...m, password: e.target.value})}
              placeholder="新密码"
            />
          </div>
        </div>

        <div className="mt-8 pt-8 border-t border-gray-100">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold">二维码配置 (自定义数量)</h3>
            <button 
              onClick={addQRCode}
              className="text-blue-600 flex items-center gap-1 text-sm font-bold hover:bg-blue-50 px-3 py-1 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" /> 添加二维码
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(m.qrcodes || []).map((qr, idx) => (
              <div key={idx} className="bg-gray-50 p-4 rounded-xl border border-gray-200 relative group">
                <button 
                  onClick={() => removeQRCode(idx)}
                  className="absolute -top-2 -right-2 bg-red-500 text-white p-1 rounded-full shadow-md opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
                <div className="space-y-3">
                  <div className="aspect-square bg-white border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center overflow-hidden">
                    {qr.url ? (
                      <img src={qr.url} className="w-full h-full object-contain" alt="qr" />
                    ) : (
                      <div className="text-gray-400 text-xs text-center p-2">
                        <ImageIcon className="w-8 h-8 mx-auto mb-1 opacity-20" />
                        请输入URL
                      </div>
                    )}
                  </div>
                  <input 
                    className="w-full border p-1.5 text-xs rounded bg-white"
                    placeholder="二维码图片 URL"
                    value={qr.url}
                    onChange={e => updateQRCode(idx, { url: e.target.value })}
                  />
                  <input 
                    className="w-full border p-1.5 text-xs rounded bg-white font-bold text-center"
                    placeholder="二维码下方文字"
                    value={qr.label}
                    onChange={e => updateQRCode(idx, { label: e.target.value })}
                  />
                </div>
              </div>
            ))}
            {(m.qrcodes || []).length === 0 && (
              <div className="md:col-span-3 py-8 text-center text-gray-400 text-sm border-2 border-dashed border-gray-200 rounded-xl">
                暂无二维码，点击上方按钮添加
              </div>
            )}
          </div>
        </div>
      </div>

      <h2 className="text-xl font-bold mb-4">产品价格管理</h2>
      <div className="space-y-4">
        {m.products.map(product => (
          <div key={product.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div 
              className="p-4 flex justify-between items-center cursor-pointer hover:bg-gray-50"
              onClick={() => setEditingProductId(editingProductId === product.id ? null : product.id)}
            >
              <div className="flex items-center gap-4">
                <img src={product.image} className="w-12 h-12 object-cover rounded" alt={product.name} />
                <span className="font-semibold text-lg">{product.name}</span>
              </div>
              {editingProductId === product.id ? <ChevronUp /> : <ChevronDown />}
            </div>

            {editingProductId === product.id && (
              <div className="p-6 border-t bg-gray-50 space-y-8">
                {/* Brackets */}
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-gray-800">价格阶梯</h3>
                    <button onClick={() => addBracket(product.id)} className="text-blue-600 flex items-center gap-1 text-sm">
                      <Plus className="w-4 h-4" /> 添加阶梯
                    </button>
                  </div>
                  <div className="space-y-2">
                    {product.brackets.map((bracket, idx) => (
                      <div key={idx} className="flex flex-wrap gap-2 items-center bg-white p-3 rounded-lg border">
                        <span className="text-sm text-gray-500">范围:</span>
                        {bracket.range === 'above' ? (
                          <span className="bg-gray-100 px-2 py-1 rounded text-sm">100cm以上</span>
                        ) : (
                          <div className="flex items-center gap-1">
                            <input 
                              type="number" className="w-16 border rounded p-1 text-sm" 
                              value={bracket.range[0]} 
                              onChange={e => {
                                const newBrackets = [...product.brackets];
                                (newBrackets[idx].range as [number, number])[0] = Number(e.target.value);
                                updateProduct(product.id, { brackets: newBrackets });
                              }}
                            />
                            <span>-</span>
                            <input 
                              type="number" className="w-16 border rounded p-1 text-sm" 
                              value={bracket.range[1]} 
                              onChange={e => {
                                const newBrackets = [...product.brackets];
                                (newBrackets[idx].range as [number, number])[1] = Number(e.target.value);
                                updateProduct(product.id, { brackets: newBrackets });
                              }}
                            />
                            <span className="text-sm">cm</span>
                          </div>
                        )}
                        <span className="text-sm text-gray-500 ml-4">中文价:</span>
                        <input 
                          type="number" className="w-20 border rounded p-1 text-sm" 
                          value={bracket.priceCn} 
                          onChange={e => {
                            const newBrackets = [...product.brackets];
                            newBrackets[idx].priceCn = Number(e.target.value);
                            updateProduct(product.id, { brackets: newBrackets });
                          }}
                        />
                        <span className="text-sm text-gray-500 ml-2">英文价:</span>
                        <input 
                          type="number" className="w-20 border rounded p-1 text-sm" 
                          value={bracket.priceEn} 
                          onChange={e => {
                            const newBrackets = [...product.brackets];
                            newBrackets[idx].priceEn = Number(e.target.value);
                            updateProduct(product.id, { brackets: newBrackets });
                          }}
                        />
                        <select 
                          className="border rounded p-1 text-sm"
                          value={bracket.unit}
                          onChange={e => {
                            const newBrackets = [...product.brackets];
                            newBrackets[idx].unit = e.target.value as any;
                            updateProduct(product.id, { brackets: newBrackets });
                          }}
                        >
                          <option value="cm">/cm</option>
                          <option value="m2">/m²</option>
                        </select>
                        <button onClick={() => removeBracket(product.id, idx)} className="ml-auto text-red-500">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Addons */}
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-gray-800">增费项目</h3>
                    <button onClick={() => addAddon(product.id)} className="text-blue-600 flex items-center gap-1 text-sm">
                      <Plus className="w-4 h-4" /> 添加项目
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {product.addons.map((addon, idx) => (
                      <div key={idx} className="flex gap-2 items-center bg-white p-3 rounded-lg border">
                        <input 
                          className="flex-1 border rounded p-1 text-sm" 
                          value={addon.name} 
                          onChange={e => {
                            const newAddons = [...product.addons];
                            newAddons[idx].name = e.target.value;
                            updateProduct(product.id, { addons: newAddons });
                          }}
                        />
                        <input 
                          type="number" className="w-16 border rounded p-1 text-sm" 
                          value={addon.price} 
                          onChange={e => {
                            const newAddons = [...product.addons];
                            newAddons[idx].price = Number(e.target.value);
                            updateProduct(product.id, { addons: newAddons });
                          }}
                        />
                        <select 
                          className="border rounded p-1 text-sm"
                          value={addon.unit}
                          onChange={e => {
                            const newAddons = [...product.addons];
                            newAddons[idx].unit = e.target.value as any;
                            updateProduct(product.id, { addons: newAddons });
                          }}
                        >
                          <option value="cm">/cm</option>
                          <option value="piece">/个</option>
                          <option value="m2">/m²</option>
                        </select>
                        <button onClick={() => removeAddon(product.id, idx)} className="text-red-500">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Default Config */}
                <div>
                  <h3 className="font-bold text-gray-800 mb-4">默认配置描述</h3>
                  <textarea 
                    className="w-full border rounded-lg p-3 text-sm h-32"
                    value={product.defaultConfig.join('\n')}
                    onChange={e => updateProduct(product.id, { defaultConfig: e.target.value.split('\n') })}
                    placeholder="每行一个配置项"
                  />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
