import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'

export default function Login() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const endpoint = tab === 'login' ? '/auth/login' : '/auth/register'
      const payload =
        tab === 'login'
          ? { email: form.email, password: form.password }
          : { name: form.name, email: form.email, password: form.password }

      const { data } = await api.post(endpoint, payload)
      localStorage.setItem('token', data.token)
      localStorage.setItem('user', JSON.stringify(data.user))
      navigate('/dashboard')
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-dark-800 flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-dark-700 border border-dark-400 rounded-2xl p-9">

        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-12 h-12 bg-brand-blue3 border border-brand-blue2 rounded-xl flex items-center justify-center mx-auto mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6 text-brand-blue" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path d="M12 2a7 7 0 0 1 7 7c0 3.5-2 6.5-5 8H10C7 15.5 5 12.5 5 9a7 7 0 0 1 7-7z" />
              <path d="M9 21h6M12 17v4" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold">HelmetAI</h1>
          <p className="text-sm text-dark-100 mt-1">Road Safety Detection Platform</p>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-1 bg-dark-600 rounded-lg p-1 mb-6">
          {['login', 'register'].map((t) => (
            <button
              key={t}
              onClick={() => { setTab(t); setError('') }}
              className={`flex-1 py-2 rounded-md text-sm font-medium transition-all ${
                tab === t
                  ? 'bg-dark-500 text-dark-50 border border-dark-300'
                  : 'text-dark-100 hover:text-dark-50'
              }`}
            >
              {t === 'login' ? 'Sign in' : 'Register'}
            </button>
          ))}
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === 'register' && (
            <div>
              <label className="block text-xs font-semibold tracking-widest uppercase text-dark-100 mb-1.5">
                Full name
              </label>
              <input
                type="text"
                placeholder="Your full name"
                value={form.name}
                onChange={set('name')}
                required
                className="w-full"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold tracking-widest uppercase text-dark-100 mb-1.5">
              Email address
            </label>
            <input
              type="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={set('email')}
              required
              className="w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold tracking-widest uppercase text-dark-100 mb-1.5">
              Password
            </label>
            <input
              type="password"
              placeholder="••••••••"
              value={form.password}
              onChange={set('password')}
              required
              minLength={6}
              className="w-full"
            />
          </div>

          {tab === 'login' && (
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm text-dark-100 cursor-pointer">
                <input type="checkbox" className="w-auto accent-brand-blue" defaultChecked />
                Remember me
              </label>
              <button type="button" className="text-sm text-brand-blue hover:underline">
                Forgot password?
              </button>
            </div>
          )}

          {error && (
            <div className="text-sm text-brand-red bg-brand-red2 border border-red-900/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full justify-center mt-2"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
                {tab === 'login' ? 'Signing in…' : 'Creating account…'}
              </span>
            ) : tab === 'login' ? (
              'Sign in →'
            ) : (
              'Create account →'
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
