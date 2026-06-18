import React, { useEffect, useState } from 'react'
import { Briefcase, Save, Check, Power } from 'lucide-react'
import { clubPositionService } from '../../services'
import { PERMISSIONS } from '../../utils/helpers'

export default function AdminPositionsPage() {
  const [positions, setPositions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selKey, setSelKey] = useState<string | null>(null)
  const [selPerms, setSelPerms] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [togglingKey, setTogglingKey] = useState<string | null>(null)

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    const list = await clubPositionService.list()
    setPositions(list)
    setLoading(false)
  }

  function select(p: any) {
    setSelKey(p.key)
    setSelPerms(p.permissions || [])
    setSaved(false)
  }

  function togglePerm(key: string) {
    setSelPerms(prev => prev.includes(key) ? prev.filter(p => p !== key) : [...prev, key])
    setSaved(false)
  }

  async function save() {
    if (!selKey) return
    setSaving(true)
    await clubPositionService.updatePermissions(selKey, selPerms)
    setPositions(prev => prev.map(p => p.key === selKey ? { ...p, permissions: selPerms } : p))
    setSaving(false); setSaved(true)
  }

  async function toggleActive(p: any) {
    setTogglingKey(p.key)
    await clubPositionService.setActive(p.key, !p.is_active)
    setPositions(prev => prev.map(x => x.key === p.key ? { ...x, is_active: !p.is_active } : x))
    setTogglingKey(null)
  }

  const selected = positions.find(p => p.key === selKey)

  return (
    <div dir="rtl">
      <div className="mb-5">
        <h1 className="text-2xl font-extrabold text-white">الوظائف والصلاحيات</h1>
        <p className="text-slate-400 text-sm mt-1">كتالوج ثابت للمناصب — يمكنك تعديل صلاحيات كل منصب وتفعيله/تعطيله</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <div className="animate-spin w-8 h-8 border-4 border-emerald-400 border-t-transparent rounded-full"/>
        </div>
      ) : (
        <div className="grid md:grid-cols-[260px_1fr] gap-4">
          {/* Positions list */}
          <div className="space-y-1.5">
            {positions.map(p => (
              <button key={p.key} onClick={() => select(p)}
                className={`w-full flex items-center gap-2.5 p-3 rounded-xl border text-right transition-all ${
                  selKey === p.key ? 'bg-emerald-900/40 border-emerald-600' : 'bg-slate-800 border-slate-700 hover:border-slate-600'
                }`}>
                <div className="w-8 h-8 rounded-lg bg-slate-700 flex items-center justify-center flex-shrink-0">
                  <Briefcase size={14} className="text-slate-300"/>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-white truncate">{p.label}</div>
                  <div className="text-xs text-slate-400">{(p.permissions || []).length} صلاحية</div>
                </div>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${p.is_active ? 'bg-emerald-700 text-emerald-100' : 'bg-slate-600 text-slate-300'}`}>
                  {p.is_active ? 'مفعّل' : 'معطّل'}
                </span>
              </button>
            ))}
          </div>

          {/* Permissions panel */}
          <div>
            {!selected ? (
              <div className="bg-slate-800 border border-slate-700 rounded-2xl text-center py-12 text-slate-500">
                <Briefcase size={28} className="mx-auto mb-2 opacity-40"/>
                <p className="text-sm">اختر منصباً لتعديل صلاحياته</p>
              </div>
            ) : (
              <div className="bg-slate-800 border border-slate-700 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <div className="font-bold text-white">{selected.label}</div>
                    <div className="text-xs text-slate-400">{selPerms.length} صلاحية محددة</div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => toggleActive(selected)} disabled={togglingKey === selected.key}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                        selected.is_active ? 'bg-red-900/40 text-red-300 hover:bg-red-900/70' : 'bg-emerald-900/40 text-emerald-300 hover:bg-emerald-900/70'
                      }`}>
                      <Power size={13}/> {selected.is_active ? 'تعطيل' : 'تفعيل'}
                    </button>
                    <button onClick={save} disabled={saving}
                      className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                        saved ? 'bg-emerald-600 text-white' : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}>
                      {saving ? '...' : saved ? <><Check size={14}/> محفوظ</> : <><Save size={14}/> حفظ</>}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 mb-4">
                  <button onClick={() => { setSelPerms(PERMISSIONS.map(p => p.key)); setSaved(false) }}
                    className="text-xs px-3 py-1.5 rounded-lg bg-slate-700 text-slate-200 hover:bg-slate-600">تحديد الكل</button>
                  <button onClick={() => { setSelPerms([]); setSaved(false) }}
                    className="text-xs px-3 py-1.5 rounded-lg bg-red-900/40 text-red-300 hover:bg-red-900/70">مسح الكل</button>
                </div>

                <div className="space-y-1.5">
                  {PERMISSIONS.map(perm => {
                    const active = selPerms.includes(perm.key)
                    return (
                      <label key={perm.key} onClick={() => togglePerm(perm.key)}
                        className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-all border ${
                          active ? 'bg-emerald-900/30 border-emerald-700' : 'bg-slate-900/40 border-slate-700 hover:border-slate-600'
                        }`}>
                        <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                          active ? 'bg-emerald-500 border-emerald-500' : 'border-slate-500'
                        }`}>
                          {active && <Check size={11} className="text-white"/>}
                        </div>
                        <span className={`text-sm ${active ? 'font-bold text-emerald-300' : 'text-slate-300'}`}>{perm.label}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
