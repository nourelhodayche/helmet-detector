import React, { useState, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'

const POLL_MS = 1500

function StatCard({ value, label, color }) {
  const clr = { blue:'text-brand-blue', green:'text-brand-green',
                 red:'text-brand-red',   amber:'text-brand-amber' }
  const empty = value === null || value === undefined
  return (
    <div className="stat-card">
      <div className={`text-3xl font-bold font-mono ${empty ? 'text-dark-300' : clr[color]}`}>
        {empty ? '—' : value}
      </div>
      <div className="text-xs uppercase tracking-widest text-dark-100 mt-1 font-semibold">{label}</div>
    </div>
  )
}

function Bar({ pct, color = 'bg-brand-blue' }) {
  return (
    <div className="h-1.5 bg-dark-500 rounded-full overflow-hidden">
      <div className={`h-full ${color} rounded-full transition-all duration-700`}
           style={{ width: `${Math.max(0, Math.min(100, pct || 0))}%` }} />
    </div>
  )
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [dragging, setDragging] = useState(false)
  const [file,     setFile]     = useState(null)
  const [job,      setJob]      = useState(null)
  const [result,   setResult]   = useState(null)
  const [error,    setError]    = useState('')
  const inputRef = useRef()
  const pollRef  = useRef()

  const startUpload = useCallback(async (f) => {
    setFile(f); setResult(null); setError('')
    setJob({ status:'uploading', progress:0 })
    const form = new FormData()
    form.append('video', f)
    try {
      const { data } = await api.post('/upload', form, {
        headers: { 'Content-Type':'multipart/form-data' },
        onUploadProgress: e => setJob({ status:'uploading',
          progress: Math.round((e.loaded/e.total)*10) }),
      })
      pollJob(data.job_id)
    } catch (err) {
      setError(err.response?.data?.error || 'Upload failed')
      setJob(null)
    }
  }, [])

  function pollJob(jobId) {
    clearInterval(pollRef.current)
    pollRef.current = setInterval(async () => {
      try {
        const { data } = await api.get(`/job/${jobId}`)
        setJob(data)
        if (data.status === 'done') {
          clearInterval(pollRef.current)
          setResult(data)
        } else if (data.status === 'error') {
          clearInterval(pollRef.current)
          setError(data.error_msg || 'Detection failed. Check Flask terminal for details.')
        }
      } catch { clearInterval(pollRef.current) }
    }, POLL_MS)
  }

  function pick(f) {
    if (!f) return
    const ext = f.name.split('.').pop().toLowerCase()
    if (!['mp4','avi','mov','mkv'].includes(ext)) {
      setError('Unsupported format. Use MP4, AVI, MOV or MKV.'); return
    }
    startUpload(f)
  }

  const processing = job && !['done','error'].includes(job.status)
  const pct        = job?.progress ?? 0
  const statusLbl  = { uploading:'Uploading…', queued:'In queue…',
    processing:'Detecting helmets…', done:'Analysis complete', error:'Error' }[job?.status] ?? 'Ready'

  // Compliance ring color
  const cr = result?.compliance_rate ?? 0
  const ringColor = cr >= 70 ? '#22c97a' : cr >= 50 ? '#f7b84f' : '#f7564f'

  return (
    <div className="p-6 flex flex-col gap-5 max-w-6xl mx-auto">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Detection Dashboard</h1>
          <p className="text-sm text-dark-100 mt-0.5">Upload a video to run YOLOv8 helmet compliance analysis</p>
        </div>
        <span className="text-xs text-dark-200 font-mono bg-dark-600 border border-dark-400 px-3 py-1.5 rounded-lg">
          Model: YOLOv8
        </span>
      </div>

      {/* Top stats */}
      <div className="grid grid-cols-4 gap-3">
        <StatCard value={result ? result.total_riders   : null} label="Total Riders" color="blue"  />
        <StatCard value={result ? result.with_helmet    : null} label="With Helmet"  color="green" />
        <StatCard value={result ? result.without_helmet : null} label="Violations"   color="red"   />
        <StatCard value={result ? `${result.compliance_rate}%` : null} label="Compliance" color="amber" />
      </div>

      {/* Upload + Preview */}
      <div className="grid grid-cols-2 gap-5">

        {/* Upload */}
        <div className="card">
          <div className="card-title">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M16 8l-4-4-4 4M12 4v12"/>
            </svg>
            Upload Video
          </div>
          <div
            onClick={() => !processing && inputRef.current.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]) }}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all
              ${dragging ? 'border-brand-blue bg-brand-blue/5' : 'border-dark-300 bg-dark-600 hover:border-brand-blue hover:bg-brand-blue/5'}
              ${processing ? 'pointer-events-none opacity-60' : ''}`}
          >
            <svg className="w-10 h-10 mx-auto mb-3 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}>
              <path d="M15 10l-4-4-4 4M11 6v10M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2"/>
            </svg>
            <p className="text-sm text-dark-100 mb-1">{file ? file.name : 'Drop your video here'}</p>
            <p className="text-xs text-dark-200">MP4, AVI, MOV, MKV — max 500 MB</p>
            <button type="button" onClick={e => { e.stopPropagation(); !processing && inputRef.current.click() }}
              className="btn-primary mt-4 mx-auto">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M16 8l-4-4-4 4M12 4v12"/>
              </svg>
              Choose file
            </button>
          </div>
          <input ref={inputRef} type="file" accept=".mp4,.avi,.mov,.mkv"
            className="hidden" onChange={e => pick(e.target.files[0])} />

          {/* Progress */}
          <div className="mt-4">
            <div className="flex justify-between text-xs text-dark-100 mb-1.5">
              <span>{statusLbl}</span>
              <span className="font-mono">{(processing || result) ? `${pct}%` : '—'}</span>
            </div>
            <Bar pct={processing ? pct : result ? 100 : 0} />
          </div>
          {error && (
            <div className="mt-3 text-xs text-brand-red bg-brand-red2 border border-red-900/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>

        {/* Video preview */}
        <div className="card">
          <div className="card-title">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <polygon points="5,3 19,12 5,21"/>
            </svg>
            Video Preview
          </div>
          <div className="bg-dark-600 rounded-xl aspect-video flex items-center justify-center border border-dark-400 overflow-hidden">
            {result?.processed_filename ? (
              <video key={result.processed_filename}
                className="w-full h-full object-contain rounded-xl" controls
                src={`/api/video/${result.processed_filename}?t=${Date.now()}`} />
            ) : processing ? (
              <div className="text-center text-dark-200">
                <svg className="w-10 h-10 mx-auto mb-3 animate-pulse text-brand-blue" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <circle cx="12" cy="12" r="3"/>
                  <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/>
                </svg>
                <p className="text-sm">Processing frames…</p>
                <p className="text-xs text-dark-200 mt-1">{pct}% complete</p>
              </div>
            ) : (
              <div className="text-center text-dark-200">
                <svg className="w-10 h-10 mx-auto mb-2 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path d="M15 10l4.553-2.069A1 1 0 0121 8.82v6.36a1 1 0 01-1.447.89L15 14M3 8a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8z"/>
                </svg>
                <p className="text-sm">No video loaded</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Results — only after completed scan */}
      {result && (
        <div className="grid grid-cols-2 gap-5">

          {/* Compliance ring */}
          <div className="card">
            <div className="card-title">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/>
              </svg>
              Compliance Rate
            </div>
            <div className="flex items-center gap-5">
              <div className="relative w-20 h-20 flex-shrink-0">
                <svg viewBox="0 0 72 72" className="-rotate-90 w-full h-full">
                  <circle cx="36" cy="36" r="28" fill="none" stroke="#1e2129" strokeWidth="7"/>
                  <circle cx="36" cy="36" r="28" fill="none"
                    stroke={ringColor} strokeWidth="7"
                    strokeDasharray="175.9"
                    strokeDashoffset={175.9 - (cr/100)*175.9}
                    strokeLinecap="round"/>
                </svg>
                <div className="absolute inset-0 flex items-center justify-center text-sm font-bold font-mono"
                  style={{ color: ringColor }}>{cr}%</div>
              </div>
              <div className="flex-1 space-y-3">
                <div>
                  <div className="flex justify-between text-xs text-dark-100 mb-1">
                    <span>With helmet</span>
                    <span className="font-mono text-brand-green">{result.with_helmet}</span>
                  </div>
                  <Bar pct={result.total_riders>0 ? (result.with_helmet/result.total_riders)*100 : 0}
                    color="bg-brand-green" />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-dark-100 mb-1">
                    <span>Without helmet</span>
                    <span className="font-mono text-brand-red">{result.without_helmet}</span>
                  </div>
                  <Bar pct={result.total_riders>0 ? (result.without_helmet/result.total_riders)*100 : 0}
                    color="bg-brand-red" />
                </div>
              </div>
            </div>


          </div>

          {/* Detection summary */}
          <div className="card">
            <div className="card-title">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2"/>
              </svg>
              Detection Summary
            </div>
            <div className="space-y-2">
              {[
                { label:'Total riders detected', val:result.total_riders,   c:'text-brand-blue',  d:'bg-brand-blue'  },
                { label:'Helmet compliant',       val:result.with_helmet,   c:'text-brand-green', d:'bg-brand-green' },
                { label:'No helmet (violation)',  val:result.without_helmet, c:'text-brand-red',  d:'bg-brand-red'   },
              ].map(({ label,val,c,d }) => (
                <div key={label} className="flex items-center justify-between px-3 py-2.5 bg-dark-600 rounded-lg border border-dark-400 text-sm">
                  <div className="flex items-center gap-2.5">
                    <span className={`w-2 h-2 rounded-full ${d}`}/>
                    <span>{label}</span>
                  </div>
                  <span className={`font-mono font-semibold ${c}`}>{val}</span>
                </div>
              ))}
            </div>

            {result.zip_filename ? (
              <a href={`/api/zip/${result.zip_filename}`} download
                className="flex items-center gap-3 mt-4 px-4 py-3 bg-brand-red2 border border-red-900/40 rounded-lg hover:bg-red-950 transition-colors group">
                <div className="w-9 h-9 rounded-lg bg-brand-red/20 flex items-center justify-center flex-shrink-0">
                  <svg className="w-5 h-5 text-brand-red" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 3v12"/>
                  </svg>
                </div>
                <div className="flex-1">
                  <div className="text-sm font-semibold text-brand-red">Download Violation Screenshots</div>
                  <div className="text-xs text-dark-100 mt-0.5">
                    {result.violation_shots} screenshot{result.violation_shots!==1?'s':''} · ZIP archive
                  </div>
                </div>
                <svg className="w-4 h-4 text-dark-200 group-hover:text-brand-red transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path d="M9 5l7 7-7 7"/>
                </svg>
              </a>
            ) : (
              <div className="flex items-center gap-2 mt-4 px-4 py-3 bg-brand-green2 border border-green-900/30 rounded-lg">
                <svg className="w-5 h-5 text-brand-green flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                </svg>
                <span className="text-sm text-brand-green font-medium">No violations detected — full compliance!</span>
              </div>
            )}

            <button onClick={() => navigate('/history')} className="btn-ghost w-full justify-center mt-3">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>
              </svg>
              View in History
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
