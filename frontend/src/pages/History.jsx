import React, { useEffect, useState } from 'react'
import api from '../services/api'

function Badge({ rate }) {
  const cls = rate >= 70
    ? 'bg-brand-green2 text-brand-green border-green-900/20'
    : rate >= 50
    ? 'bg-brand-amber2 text-brand-amber border-amber-900/20'
    : 'bg-brand-red2 text-brand-red border-red-900/20'
  return <span className={`badge font-mono border ${cls}`}>{rate}%</span>
}

function StatusDot({ status }) {
  const map = {
    done:       ['bg-brand-green',                'Done'],
    processing: ['bg-brand-amber animate-pulse',  'Processing'],
    queued:     ['bg-dark-200 animate-pulse',      'Queued'],
    error:      ['bg-brand-red',                  'Error'],
  }
  const [dot, lbl] = map[status] || map.done
  return (
    <div className="flex items-center gap-1.5 text-xs text-dark-100">
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`}/>
      {lbl}
    </div>
  )
}

export default function History() {
  const [jobs,    setJobs]    = useState([])
  const [stats,   setStats]   = useState(null)
  const [loading, setLoading] = useState(true)
  const [search,  setSearch]  = useState('')
  const [del,     setDel]     = useState(null)

  async function load() {
    try {
      const [jr, sr] = await Promise.all([api.get('/history'), api.get('/stats')])
      setJobs(jr.data)
      setStats(sr.data)
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  // Auto-refresh while jobs are active
  useEffect(() => {
    if (!jobs.some(j => ['processing','queued'].includes(j.status))) return
    const id = setInterval(load, 2500)
    return () => clearInterval(id)
  }, [jobs])

  async function handleDelete(id) {
    setDel(id)
    try {
      await api.delete(`/history/${id}`)
      const [jr, sr] = await Promise.all([api.get('/history'), api.get('/stats')])
      setJobs(jr.data); setStats(sr.data)
    } finally { setDel(null) }
  }

  const filtered  = jobs.filter(j =>
    j.original_name.toLowerCase().includes(search.toLowerCase()))
  const doneJobs  = jobs.filter(j => j.status === 'done')

  const fmt = d => new Date(d).toLocaleDateString('en-GB',
    { day:'numeric', month:'short', year:'numeric' })

  return (
    <div className="p-6 flex flex-col gap-5 max-w-6xl mx-auto">

      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Analysis History</h1>
        <div className="flex items-center gap-2 bg-dark-700 border border-dark-400 rounded-lg px-3 py-2 min-w-52">
          <svg className="w-4 h-4 text-dark-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input type="text" placeholder="Search videos…" value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-transparent border-none outline-none p-0 text-sm text-dark-50 placeholder-dark-200 flex-1"/>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { val: jobs.length,                                              lbl:'Total Scans',      c:'text-brand-blue'  },
          { val: doneJobs.length>0 ? `${stats?.avg_compliance ?? 0}%`:'—', lbl:'Avg Compliance',   c:'text-brand-green' },
          { val: doneJobs.length>0 ? (stats?.total_violations ?? 0)  :'—', lbl:'Total Violations', c:'text-brand-red'   },
          { val: doneJobs.length>0 ? (stats?.total_riders ?? 0)      :'—', lbl:'Riders Scanned',   c:'text-brand-amber' },
        ].map(({ val,lbl,c }) => (
          <div key={lbl} className="stat-card">
            <div className={`text-2xl font-bold font-mono ${c}`}>{val}</div>
            <div className="text-xs uppercase tracking-widest text-dark-100 mt-1 font-semibold">{lbl}</div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="bg-dark-700 border border-dark-400 rounded-xl overflow-hidden">
        <div className="grid grid-cols-[2fr_1.2fr_0.7fr_0.7fr_0.9fr_1.2fr] px-5 py-3 bg-dark-600 border-b border-dark-400
                        text-xs font-bold tracking-widest uppercase text-dark-200">
          <span>Video</span><span>Date</span><span>Riders</span>
          <span>Violations</span><span>Compliance</span><span>Actions</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-dark-200">
            <svg className="w-5 h-5 animate-spin mr-2" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"/>
            </svg>
            Loading…
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-dark-200">
            <svg className="w-10 h-10 mx-auto mb-3 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>
            </svg>
            <p className="text-sm">{search ? 'No matching videos' : 'No videos analyzed yet'}</p>
          </div>
        ) : filtered.map((job, i) => (
          <div key={job.id}
            className={`grid grid-cols-[2fr_1.2fr_0.7fr_0.7fr_0.9fr_1.2fr] px-5 py-3.5 text-sm items-center
              transition-colors hover:bg-dark-600 ${i < filtered.length-1 ? 'border-b border-dark-400':''}`}>

            {/* Name */}
            <div className="flex items-center gap-2 font-medium truncate pr-2">
              <svg className="w-4 h-4 text-dark-200 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path d="M15 10l4.553-2.069A1 1 0 0121 8.82v6.36a1 1 0 01-1.447.89L15 14M3 8a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8z"/>
              </svg>
              <span className="truncate">{job.original_name}</span>
            </div>

            <span className="text-dark-100">{fmt(job.created_at)}</span>

            {/* Riders */}
            <span className="font-mono">
              {job.status==='done' ? job.total_riders : <span className="text-dark-200">—</span>}
            </span>

            {/* Violations */}
            <span className={`font-mono ${job.status==='done' ? 'text-brand-red' : 'text-dark-200'}`}>
              {job.status==='done' ? job.without_helmet : '—'}
            </span>

            {/* Compliance / status */}
            {job.status==='done'
              ? <Badge rate={job.compliance_rate ?? 0} />
              : <StatusDot status={job.status} />}

            {/* Actions */}
            <div className="flex gap-1.5">
              {job.status==='done' && job.processed_filename && (
                <a href={`/api/video/${job.processed_filename}`} target="_blank" rel="noreferrer"
                  title="Watch processed video"
                  className="w-7 h-7 rounded-md border border-dark-400 bg-dark-600 text-dark-100
                             flex items-center justify-center hover:border-brand-blue hover:text-brand-blue transition-colors">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                  </svg>
                </a>
              )}
              {job.status==='done' && job.zip_filename && (
                <a href={`/api/zip/${job.zip_filename}`} download
                  title={`Download ${job.violation_shots} violation screenshots`}
                  className="w-7 h-7 rounded-md border border-dark-400 bg-dark-600 text-dark-100
                             flex items-center justify-center hover:border-brand-red hover:text-brand-red transition-colors">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 3v12"/>
                  </svg>
                </a>
              )}
              <button onClick={() => handleDelete(job.id)} disabled={del===job.id}
                title="Delete"
                className="w-7 h-7 rounded-md border border-dark-400 bg-dark-600 text-dark-100
                           flex items-center justify-center hover:border-brand-red hover:text-brand-red
                           transition-colors disabled:opacity-40">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <polyline points="3,6 5,6 21,6"/>
                  <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/>
                </svg>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
