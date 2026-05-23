import { createBrowserRouter, Navigate } from 'react-router'
import { RequireAuth } from './App'
import { AccountPage } from './pages/AccountPage'
import { ApiPage } from './pages/ApiPage'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { MailboxPage } from './pages/MailboxPage'
import { MessagePage } from './pages/MessagePage'
import { SettingsPage } from './pages/SettingsPage'

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: <RequireAuth />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'accounts', element: <AccountPage /> },
      { path: 'accounts/:accountId', element: <MailboxPage /> },
      { path: 'accounts/:accountId/messages/:messageId', element: <MessagePage /> },
      { path: 'docs', element: <ApiPage /> },
      { path: 'settings', element: <SettingsPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
