import React, { useEffect, useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { clubInviteService } from '../services'
import { Alert, Spinner } from '../components/ui'
import { UserPlus } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function ClubRegisterPage() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') || ''

  const [invite, setInvite] = useState<any>(null)
  const [loadingInvite, setLoadingInvite] = useState(true)
  const [form, setForm] = useState({ name: '', phone: '', pass: '', confirm: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }))

  useEffect(() => {
    if (!token) { setLoadingInvite(false); setError('رابط الدعوة غير صالح'); return }
    clubInviteService.getByToken(token).then(inv => {
      if (!inv) setError('الدعوة غير موجودة أو تم استخدامها من قبل')
      else {
        setInvite(inv)
        setForm(p => ({ ...p, name: inv.full_name || '', phone: inv.phone || '' }))
      }
      setLoadingInvite(false)
    })
  }, [token])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!invite) return
    if (!form.name || !form.pass) { setError('جميع الحقول مطلوبة'); return }
    if (form.pass !== form.confirm) { setError('كلمتا المرور غير متطابقتين'); return }
    if (form.pass.length < 6) { setError('كلمة المرور 6 أحرف على الأقل'); return }
    setLoading(true); setError('')
    const { error: err } = await signUp(invite.email, form.pass, form.name)
    if (err) { setError(err.message || 'حدث خطأ'); setLoading(false); return }
    // Wait briefly for the auth session/profile trigger, then accept the invite
    const { data: { session } } = await supabase.auth.getSession()
    const userId = session?.user?.id
    if (userId) {
      await clubInviteService.acceptByToken(token, userId)
      if (form.phone) {
        await supabase.from('profiles').update({ phone: form.phone }).eq('id', userId)
      }
    }
    navigate('/complete-profile')
  }

  if (loadingInvite) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#F0F4F8' }}>
        <Spinner size="lg" />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-5" style={{ background: '#F0F4F8' }}>
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-7">
          <div className="w-16 h-16 rounded-3xl flex items-center justify-center mx-auto mb-3 overflow-hidden"
            style={{ background: 'linear-gradient(135deg,#0f766e,#1D9E75)', boxShadow: '0 6px 20px rgba(29,158,117,0.35)' }}>
            <img src="/logo.png" alt="TA" className="w-11 h-11 object-contain"
              onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
            />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">دعوة للانضمام إلى النادي</h1>
          <p className="text-sm text-slate-500 mt-1">أكمل بياناتك لتفعيل حسابك</p>
        </div>

        <div className="bg-white rounded-3xl p-7" style={{ boxShadow: '0 4px 24px rgba(15,23,42,0.10)' }}>
          {error && (
            <div className="mb-4">
              <Alert type="error" message={error} onClose={() => setError('')} />
            </div>
          )}

          {!invite ? (
            <p className="text-sm text-slate-500 text-center py-4">لا يمكن إكمال التسجيل بدون رابط دعوة صالح من أدمن النادي.</p>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="form-label">البريد الإلكتروني</label>
                <input className="form-input bg-slate-50" value={invite.email} disabled dir="ltr" />
              </div>

              <div>
                <label className="form-label">الاسم الكامل <span className="text-red-500">*</span></label>
                <input
                  className="form-input"
                  value={form.name}
                  onChange={e => set('name', e.target.value)}
                  placeholder="محمد علي"
                  autoComplete="name"
                />
              </div>

              <div>
                <label className="form-label">رقم الجوال</label>
                <input
                  className="form-input"
                  value={form.phone}
                  onChange={e => set('phone', e.target.value)}
                  placeholder="05XXXXXXXX"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="form-label">كلمة المرور <span className="text-red-500">*</span></label>
                <input
                  className="form-input"
                  type="password"
                  value={form.pass}
                  onChange={e => set('pass', e.target.value)}
                  placeholder="6 أحرف على الأقل"
                  autoComplete="new-password"
                />
              </div>

              <div>
                <label className="form-label">تأكيد كلمة المرور <span className="text-red-500">*</span></label>
                <input
                  className="form-input"
                  type="password"
                  value={form.confirm}
                  onChange={e => set('confirm', e.target.value)}
                  placeholder="أعد كتابة كلمة المرور"
                  autoComplete="new-password"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary w-full justify-center py-3.5 text-base gap-2 mt-1">
                {loading ? <Spinner size="sm" /> : <><UserPlus size={18} />إنشاء الحساب</>}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-sm text-slate-500 mt-5">
          لديك حساب؟{' '}
          <Link to="/login" className="text-brand-600 font-extrabold hover:underline">
            تسجيل الدخول
          </Link>
        </p>
      </div>
    </div>
  )
}
