import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, CircleCheck, Inbox, LoaderCircle, X } from 'lucide-react';
import { errorText, fetchPage } from './firebase.js';

export const num = value => new Intl.NumberFormat('ar-YE').format(value);
export const grades = { 6: 'السادس', 7: 'السابع', 8: 'الثامن', 9: 'التاسع' };
export const roles = { admin: 'الإدارة', registrar: 'مسؤول التسجيل والمتابعة', teacher: 'المعلم', parent: 'ولي الأمر', student: 'الطالب' };
export const types = { video: 'شرح مسجّل', exercise: 'تمرين تفاعلي', exam: 'نموذج اختبار' };
export const states = { new: 'جديد', review: 'قيد المراجعة', accepted: 'مقبول', enrolled: 'ملتحق', closed: 'مغلق' };
export function Logo() { return <img className="logo" src="/brand/logo.png" alt="ارتقاء" />; }
export function Notice({ error, children }) {
  if (!error && !children) return null;
  const Icon = error ? AlertCircle : CircleCheck;
  return <div className={`notice ${error ? 'error' : 'success'}`} role={error ? 'alert' : 'status'}><Icon size={20}/><span>{error ? errorText(error) : children}</span></div>;
}
export function Loading({ label = 'جارٍ تحميل البيانات…' }) {
  return <div className="state" role="status"><LoaderCircle className="spin" size={25}/><span>{label}</span></div>;
}
export function Empty({ children }) { return <div className="state"><Inbox size={24}/><span>{children}</span></div>; }
export function Button({ children, secondary = false, ...props }) {
  return <button type="button" {...props} className={`button ${secondary ? 'secondary' : 'primary'} ${props.className ?? ''}`}>{children}</button>;
}
export function Field({ label, children, ...props }) {
  return <label className="field"><span>{label}</span>{children || <input {...props}/>}</label>;
}
export function Select({ label, options, placeholder = 'اختر…', ...props }) {
  return <Field label={label}><select {...props}><option value="">{placeholder}</option>{options.map(([value, title]) => <option key={value} value={value}>{title}</option>)}</select></Field>;
}
export const gradeOptions = Object.entries(grades);
export const roleOptions = Object.entries(roles);
export function useAction(run) {
  const lock = useRef(false);
  const [state, set] = useState({ busy: false });
  async function perform(...args) {
    if (lock.current) return;
    lock.current = true;
    set({ busy: true });
    try {
      await run(...args);
      set({ busy: false, success: true });
    } catch (error) {
      set({ busy: false, error });
    } finally {
      lock.current = false;
    }
  }
  return { ...state, perform };
}
export function Form({ run, submit = 'حفظ', children, success = 'تم الحفظ.', className = '' }) {
  const action = useAction(run);
  return <form className={className} onSubmit={event => {
    event.preventDefault();
    void action.perform(new FormData(event.currentTarget));
  }}>
    <fieldset disabled={action.busy}>{children}</fieldset>
    <Notice error={action.error}>{action.success && success}</Notice>
    <Button type="submit" disabled={action.busy}>{action.busy ? 'جارٍ الحفظ…' : submit}</Button>
  </form>;
}
export function Panel({ title, children, actions }) {
  return <section className="panel"><div className="panel-heading"><h2>{title}</h2>{actions}</div>{children}</section>;
}
export function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} onCancel={event => { event.preventDefault(); close(); }}>
    <div className="dialog-heading"><h2>{title}</h2><button type="button" className="icon-button" aria-label="إغلاق" onClick={close}><X size={22}/></button></div>
    {children}
  </dialog>;
}
export function List({ spec, revision = 0, title, empty, render, actions, layout = '' }) {
  const [state, set] = useState({ loading: true, cursors: [null] });
  const [page, setPage] = useState({ index: 0, cursor: null });
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify(spec);
  useEffect(() => { setPage({ index: 0, cursor: null }); }, [key, revision]);
  useEffect(() => {
    let active = true;
    set(previous => ({ loading: true, total: page.index ? previous.total : undefined, cursors: page.index ? previous.cursors : [null] }));
    fetchPage(JSON.parse(key), page.cursor).then(result => {
      if (!active) return;
      set(previous => ({ ...result, total: result.total ?? previous.total,
        cursors: [...previous.cursors.slice(0, page.index + 1), ...(result.next ? [result.next] : [])] }));
    }).catch(error => { if (active) set({ error }); });
    return () => { active = false; };
  }, [key, page, revision, retry]);
  const hasNext = state.next && (state.total == null || (page.index + 1) * 12 < state.total);
  return <Panel title={title} actions={<div className="panel-actions">
    {state.total !== undefined && <span className="pill">{num(state.total)}</span>}{actions}
  </div>}>
    {state.loading ? <Loading/> : state.error ? <>
      <Notice error={state.error}/><Button secondary onClick={() => { setPage({ index: 0, cursor: null }); setRetry(v => v + 1); }}>إعادة المحاولة</Button>
    </> : state.rows.length ? <div className={`records ${layout}`}>{state.rows.map(render)}</div> : <Empty>{empty}</Empty>}
    {(page.index > 0 || hasNext) && !state.loading && !state.error && <div className="pagination">
      <Button secondary disabled={page.index === 0} onClick={() => setPage({ index: page.index - 1, cursor: state.cursors[page.index - 1] })}>السابق</Button>
      <span>صفحة {num(page.index + 1)}</span>
      <Button secondary disabled={!hasNext} onClick={() => setPage({ index: page.index + 1, cursor: state.next })}>التالي <ArrowLeft size={16}/></Button>
    </div>}
  </Panel>;
}
export function Row({ title, subtitle, children, icon: Icon }) {
  return <article className="row">
    <div className="row-identity">{Icon && <span className="tile-icon"><Icon size={20}/></span>}<div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div></div>
    {children && <div className="row-actions">{children}</div>}
  </article>;
}
