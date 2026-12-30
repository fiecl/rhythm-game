import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/home/home.component').then(m => m.HomeComponent) },
  { path: 'upload', loadComponent: () => import('./pages/upload/upload.component').then(m => m.UploadComponent) },
  { path: 'songs', loadComponent: () => import('./pages/song-select/song-select.component').then(m => m.SongSelectComponent) },
  { path: 'play/:chartId', loadComponent: () => import('./pages/play/play.component').then(m => m.PlayComponent) },
  { path: '**', redirectTo: '' },
];
