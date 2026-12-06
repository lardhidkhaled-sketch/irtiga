import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useParams } from 'react-router-dom';
import {
  ArrowLeft, BookOpen, ChartNoAxesCombined, ChevronLeft, ClipboardList, Eye, EyeOff,
  GraduationCap, LayoutDashboard, LockKeyhole, LogOut, Menu, UserRound, Users, X
} from 'lucide-react';
import { configured, login, logout, watchSession } from './firebase.js';
import { Button, Loading, Logo, Notice, grades, roles, useAction } from './ui.jsx';
import { Accounts, ContentAdmin, Groups, Registrations } from './staff.jsx';
import { Curriculum, Monitoring, ParentView } from './learning.jsx';
import './style.css';

const navigation = {
  admin: [
    ['accounts', 'الحسابات', Users, Accounts],
    ['groups', 'المجموعات', GraduationCap, Groups],
    ['registrations', 'طلبات التسجيل', ClipboardList, Registrations],
    ['content', 'المحتوى التعليمي', BookOpen, ContentAdmin]
  ],
  registrar: [
    ['registrations', 'طلبات التسجيل', ClipboardList, Registrations],
    ['groups', 'المجموعات', Users, Groups]
  ],
  teacher: [['groups', 'مجموعاتي', Users, Groups]],
  parent: [['follow-up', 'متابعة الطلاب', ChartNoAxesCombined, ParentView]],
  student: [
    ['learn', 'المحتوى التعليمي', BookOpen, Curriculum],
    ['results', 'حضوري ونتائجي', ChartNoAxesCombined, ({ me }) => <Monitoring student={me} showSolutions/>]
  ],
};
const home = me => `/app/${me.role}/${navigation[me.role][0][0]}`;

function Login({ session }) {
  const [visible, setVisible] = useState(false);
  const action = useAction(form => login(form.get('username'), form.get('password')));
  const signOff = useAction(logout);
  return <main className="login">
    <section className="login-main">
      <div className="login-inner">
        <header className="login-brand"><Logo/><span className="brand-divider"></span><span>منصّة تعلّم الرياضيات</span></header>
        <div className="login-heading">
          <h1>تسجيل الدخول</h1>
          <p>أدخل اسم المستخدم وكلمة المرور للمتابعة.</p>
        </div>
        {session.loading ? <Loading label="جارٍ التحقق من الجلسة…"/> : session.user ? <>
          <Notice error={session.error ?? new Error('الحساب غير مفعّل في ارتقاء. تواصل مع الإدارة.')}/>
          <Button secondary disabled={signOff.busy} onClick={() => signOff.perform()}>العودة إلى تسجيل الدخول</Button>
        </> : <form className="login-form" onSubmit={event => { event.preventDefault(); void action.perform(new FormData(event.currentTarget)); }}>
          <label className="field">
            <span>اسم المستخدم</span>
            <span className="input-icon"><UserRound size={19}/><input name="username" placeholder="أدخل اسم المستخدم" required autoComplete="username" autoCapitalize="none" spellCheck={false}/></span>
          </label>
          <label className="field">
            <span>كلمة المرور</span>
            <span className="input-icon"><LockKeyhole size={19}/><input name="password" placeholder="أدخل كلمة المرور" required autoComplete="current-password" type={visible ? 'text' : 'password'}/>
              <button type="button" className="icon-button" onClick={() => setVisible(value => !value)} aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></span>
          </label>
          <Notice error={action.error ?? session.error}/>
          <Button type="submit" disabled={action.busy}>{action.busy ? 'جارٍ تسجيل الدخول…' : 'دخول'}<ArrowLeft size={19}/></Button>
          {!configured && <small className="muted">اتصال Firebase غير مُعدّ لهذه النسخة.</small>}
        </form>}
        <p className="login-help">نسيت بيانات الدخول؟ <strong>تواصل مع الإدارة</strong></p>
        <footer className="login-footer">© {new Intl.NumberFormat('ar-YE', { useGrouping: false }).format(new Date().getFullYear())} ارتقاء</footer>
      </div>
    </section>
    <aside className="login-visual" aria-label="الرياضيات وفق المنهج اليمني">
      <div className="visual-photo"></div>
      <div className="visual-content">
        <span className="visual-icon"><GraduationCap size={27}/></span>
        <h2>الرياضيات<br/>وفق المنهج اليمني</h2>
        <p>من الصف السادس إلى الصف التاسع</p>
      </div>
    </aside>
  </main>;
}

function Workspace({ me }) {
  const { role, section } = useParams();
  const [menu, setMenu] = useState(false);
  const signOff = useAction(logout);
  if (me.role !== role) return <Navigate to={home(me)} replace/>;
  const items = navigation[me.role];
  const selected = items.find(item => item[0] === section);
  if (!selected) return <Navigate to={home(me)} replace/>;
  const [, title, , View] = selected;
  return <div className="workspace">
    <a className="skip-link" href="#main">انتقل إلى المحتوى</a>
    {menu && <button type="button" className="backdrop" onClick={() => setMenu(false)} aria-label="إغلاق القائمة"/>}
    <aside className={`sidebar ${menu ? 'open' : ''}`}>
      <div className="sidebar-brand"><Link to={home(me)} onClick={() => setMenu(false)}><Logo/></Link>
        <button type="button" className="icon-button mobile" aria-label="إغلاق القائمة" onClick={() => setMenu(false)}><X size={20}/></button></div>
      <nav aria-label="لوحة المستخدم">{items.map(([path, label, Icon]) =>
        <NavLink key={path} to={`/app/${role}/${path}`} onClick={() => setMenu(false)}>
          <Icon size={20}/><span>{label}</span><ChevronLeft className="nav-chevron" size={16}/>
        </NavLink>)}</nav>
      <div className="sidebar-footer">
        <div className="user-profile"><span className="tile-icon"><UserRound size={19}/></span><div><strong>{me.name}</strong><small>{roles[me.role]}</small></div></div>
        <Notice error={signOff.error}/>
        <Button secondary className="signout" disabled={signOff.busy} onClick={() => signOff.perform()}><LogOut size={17}/> تسجيل الخروج</Button>
      </div>
    </aside>
    <div className="workspace-body">
      <header className="topbar">
        <div><button type="button" className="icon-button mobile" aria-label="فتح القائمة" aria-expanded={menu} onClick={() => setMenu(true)}><Menu size={23}/></button>
          <LayoutDashboard size={18}/> <span>لوحة {roles[me.role]}</span></div>
        {me.role === 'student' && <span className="pill">الصف {grades[me.grade]}</span>}
      </header>
      <main className="workspace-content" id="main">
        <div className="page-title"><h1>{title}</h1></div>
        <View key={`${me.id}:${me.role}:${section}`} me={me}/>
      </main>
    </div>
  </div>;
}

function App() {
  const [session, setSession] = useState({ loading: true });
  useEffect(() => watchSession(setSession), []);
  const me = navigation[session.profile?.role] ? session.profile : null;
  return <Routes>
    <Route path="/" element={me ? <Navigate to={home(me)} replace/> : <Login session={session}/>}/>
    <Route path="/app/:role/:section" element={session.loading ? <Loading label="جارٍ التحقق من الجلسة…"/> : me ? <Workspace me={me}/> : <Navigate to="/" replace/>}/>
    <Route path="*" element={<Navigate to={me ? home(me) : '/'} replace/>}/>
  </Routes>;
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App/></BrowserRouter>);
