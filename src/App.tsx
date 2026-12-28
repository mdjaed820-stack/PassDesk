/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppLayout } from './components/Layout';
import { StoreProvider, useStore } from './context/StoreContext';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { OrdersPage } from './pages/OrdersPage';
import { PayPage } from './pages/PayPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ReleasesPage } from './pages/ReleasesPage';
import { StorefrontPage } from './pages/StorefrontPage';
import { TermsPage } from './pages/TermsPage';

function AppRoutes() {
  const { route } = useStore();

  switch (route.page) {
    case 'home':
      return <StorefrontPage />;
    case 'product':
      return <ProductDetailPage slug={route.slug} />;
    case 'pay':
      return (
        <PayPage
          planId={route.planId}
          bundleId={route.bundleId}
          renewOrderId={route.renewOrderId}
        />
      );
    case 'orders':
      return <OrdersPage />;
    case 'account':
      return <AccountPage />;
    case 'terms':
      return <TermsPage />;
    case 'releases':
      return <ReleasesPage version={route.version} />;
    case 'admin':
      return <AdminPage />;
  }
}

export default function App() {
  return (
    <StoreProvider>
      <AppLayout>
        <AppRoutes />
      </AppLayout>
    </StoreProvider>
  );
}
