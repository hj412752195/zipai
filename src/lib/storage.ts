import { Manufacturer, Product } from '../types';
import { products as defaultProducts } from '../data/pricingData';

const STORAGE_KEY = 'ad_ai_system_data';
const ADMIN_KEY = 'ad_ai_admin_auth';

interface AppData {
  manufacturers: Manufacturer[];
}

const initialData: AppData = {
  manufacturers: [
    {
      id: 'm1',
      username: 'admin',
      password: 'admin123',
      name: '默认厂家',
      products: defaultProducts,
      status: 'active',
      apiUrl: 'https://www.vivaapi.cn/v1/chat/completions',
      apiKey: ''
    }
  ]
};

export const storageService = {
  getData(): AppData {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initialData));
      return initialData;
    }
    return JSON.parse(data);
  },

  saveData(data: AppData) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  },

  getManufacturers(): Manufacturer[] {
    return this.getData().manufacturers;
  },

  saveManufacturer(manufacturer: Manufacturer) {
    const data = this.getData();
    const index = data.manufacturers.findIndex(m => m.id === manufacturer.id);
    if (index > -1) {
      data.manufacturers[index] = manufacturer;
    } else {
      data.manufacturers.push(manufacturer);
    }
    this.saveData(data);
  },

  deleteManufacturer(id: string) {
    const data = this.getData();
    data.manufacturers = data.manufacturers.filter(m => m.id !== id);
    this.saveData(data);
  },

  login(username: string, password: string): Manufacturer | 'admin' | null {
    if (username === 'superadmin' && password === 'admin888') {
      return 'admin';
    }
    const manufacturers = this.getManufacturers();
    const found = manufacturers.find(m => m.username === username && m.password === password);
    if (found && found.status === 'active') {
      return found;
    }
    return null;
  }
};
