import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Api } from './api';

// inject() must run before the first await (it only works synchronously in a guard)
const signedIn: CanActivateFn = async () => {
  const api = inject(Api);
  const router = inject(Router);
  const user = api.user() === undefined ? await api.loadMe() : api.user();
  return user ? true : router.parseUrl('/login');
};

const signedOut: CanActivateFn = async () => {
  const api = inject(Api);
  const router = inject(Router);
  const user = api.user() === undefined ? await api.loadMe() : api.user();
  return user ? router.parseUrl('/') : true;
};

export const routes: Routes = [
  { path: 'login', canActivate: [signedOut], loadComponent: () => import('./pages/login').then((m) => m.LoginPage), title: 'Sign in · Wardrobe' },
  {
    path: '',
    canActivateChild: [signedIn],
    children: [
      { path: '', loadComponent: () => import('./pages/today').then((m) => m.TodayPage), title: 'Wardrobe' },
      { path: 'closet', loadComponent: () => import('./pages/closet').then((m) => m.ClosetPage), title: 'Closet' },
      { path: 'closet/:id', loadComponent: () => import('./pages/item-detail').then((m) => m.ItemDetailPage), title: 'Item' },
      { path: 'outfits', loadComponent: () => import('./pages/outfits').then((m) => m.OutfitsPage), title: 'Outfits' },
      { path: 'shop', loadComponent: () => import('./pages/shop').then((m) => m.ShopPage), title: 'Shopping' },
      { path: 'trip', loadComponent: () => import('./pages/trip').then((m) => m.TripPage), title: 'Trip packer' },
      { path: 'stats', loadComponent: () => import('./pages/stats').then((m) => m.StatsPage), title: 'Insights' },
      { path: 'history', loadComponent: () => import('./pages/history').then((m) => m.HistoryPage), title: 'Wear history' },
      { path: 'settings', loadComponent: () => import('./pages/settings').then((m) => m.SettingsPage), title: 'Settings' },
      { path: 'more', loadComponent: () => import('./pages/more').then((m) => m.MorePage), title: 'More' },
    ],
  },
  { path: '**', redirectTo: '' },
];
