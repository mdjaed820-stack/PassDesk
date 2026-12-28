import type { ComponentType, ReactNode } from 'react';
import { AdminPage } from './AdminPage';
import { AppLayout } from './Layout';
import { StorefrontPage } from './StorefrontPage';

export interface ThemeDefinition {
  id: string;
  version: string;
  name: string;
  description: string;
  Layout: ComponentType<{ children: ReactNode }>;
  StorefrontPage: ComponentType;
  AdminPage: ComponentType;
}

export const themeV1: ThemeDefinition = {
  id: '1',
  version: '1.0.0',
  name: 'Dark Obsidian & Indigo SaaS',
  description: 'Immutable v1.0.0 storefront, checkout, and admin console baseline.',
  Layout: AppLayout,
  StorefrontPage,
  AdminPage,
};
