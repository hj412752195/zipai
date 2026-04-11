import { Manufacturer } from '../types';
import { manufacturers as defaultManufacturers } from '../data/manufacturersData';

const STORAGE_KEY = 'ad_ai_system_data';

interface AppData {
  manufacturers: Manufacturer[];
}

export const storageService = {
  getData(): AppData {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) {
      return { manufacturers: defaultManufacturers };
    }
    try {
      const parsedData = JSON.parse(data) as AppData;
      // Migration: update old image paths
      let migrated = false;
      parsedData.manufacturers.forEach(m => {
        if (m.products) {
          m.products.forEach(p => {
            if (p.image && p.image.startsWith('/') && !p.image.startsWith('/images/products/')) {
              p.image = `/images/products${p.image}`;
              migrated = true;
            }
          });
        }
      });
      if (migrated) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsedData));
      }
      return parsedData;
    } catch (e) {
      return { manufacturers: defaultManufacturers };
    }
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
