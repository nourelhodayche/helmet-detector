import React from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'

export default function Layout() {
  const navigate = useNavigate()
  const user = JSON.parse(localStorage.getItem('user') || '{}')
  const initials = user.name
    ? user.name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : '?'

  function logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    navigate('/login')
  }

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="sticky top-0 z-10 flex items-center justify-between px-6 h-13 bg-dark-700 border-b border-dark-400">
        <div className="flex items-center gap-2 text-sm font-bold tracking-wide">
          <span className="w-2 h-2 bg-brand-blue rounded-full inline-block" />
          HelmetAI
        </div>
        <div className="flex gap-1">
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" />
            </svg>
            Dashboard
          </NavLink>
          <NavLink
            to="/history"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" />
            </svg>
            History
          </NavLink>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-sm text-dark-100">
            <div className="w-7 h-7 rounded-full bg-brand-blue2 border border-brand-blue flex items-center justify-center text-xs font-bold text-brand-blue">
              {initials}
            </div>
            {user.name}
          </div>
          <button
            onClick={logout}
            className="text-xs text-dark-200 hover:text-brand-red transition-colors px-2 py-1 rounded"
          >
            Sign out
          </button>
        </div>
      </nav>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
