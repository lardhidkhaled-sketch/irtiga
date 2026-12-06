import React, { useEffect, useState } from 'react';
import { BookOpen, ClipboardList, FileVideo, Link2, Plus, Users } from 'lucide-react';
import { fetchPage, mutate, uploadVideo } from './firebase.js';
import { Monitoring } from './learning.jsx';
import {
  Button, Dialog, Field, Form, List, Notice, Panel, Row, Select,
  gradeOptions, grades, num, roleOptions, roles, states, types, useAction
} from './ui.jsx';

const formValues = form => Object.fromEntries(form);
const op = () => globalThis.crypto.randomUUID();

function Picker({ name, label, path = 'profiles', filters = [], assignment = false, required = true, initial }) {
  const [selected, setSelected] = useState(initial ?? '');
  const [cursor, setCursor] = useState(null);
  const [page, setPage] = useState({ loading: true });
  const key = JSON.stringify([path, filters]);
  useEffect(() => { setCursor(null); }, [key]);
  useEffect(() => {
    let live = true;
    setPage({ loading: true });
    const [path, filters] = JSON.parse(key);
    fetchPage({ path, filters }, cursor).then(data => { if (live) setPage(data); })
      .catch(error => { if (live) setPage({ error }); });
    return () => { live = false; };
  }, [key, cursor]);
  const rows = page.rows ?? [];
  const selectedId = typeof selected === 'object' ? selected.id : selected;
  const options = rows.map(row => [row.id, row.username ? `${row.name} · ${row.username}` : row.name]);
  if (selectedId && !rows.some(row => row.id === selectedId)) options.unshift([selectedId, selected.name ?? 'الاختيار الحالي']);
  return <div className="picker">
    <Select label={label} name={name} required={required} options={options} value={selectedId}
      placeholder={assignment ? 'بلا إسناد' : 'اختر…'}
      onChange={event => setSelected(rows.find(row => row.id === event.target.value) || event.target.value)}/>
    {page.loading && <small>جارٍ تحميل الخيارات…</small>}
    <Notice error={page.error}/>
    {!page.loading && !rows.length && !page.error && <small>لا توجد سجلات في هذه الصفحة.</small>}
    {(cursor || page.next) && <div className="picker-pages">
      {cursor && <button type="button" onClick={() => setCursor(null)}>أول الخيارات</button>}
      {page.next && <button type="button" onClick={() => setCursor(page.next)}>خيارات تالية</button>}
    </div>}
  </div>;
}

function AccountForm({ item, mode, done }) {
  const [role, setRole] = useState(item?.role ?? 'student');
  const [operationId] = useState(op);
  const reset = mode === 'reset';
  return <Form run={async form => {
    const values = formValues(form);
    await mutate(reset ? 'resetPassword' : item ? 'accountRole' : 'createAccount',
      { ...values, uid: item?.id, grade: Number(values.grade) || null, operationId });
    done();
  }} submit={reset ? 'تعيين كلمة المرور' : item ? 'حفظ الدور' : 'إنشاء الحساب'}>
    {!item && <>
      <Field label="الاسم الكامل" name="name" maxLength={100} required/>
      <Field label="اسم المستخدم" name="username" autoComplete="off" minLength={3} maxLength={24} required/>
    </>}
    {!reset && <Select label="الدور" name="role" value={role} onChange={event => setRole(event.target.value)} options={roleOptions} required/>}
    {!reset && role === 'student' && <Select label="الصف" name="grade" options={gradeOptions} defaultValue={item?.grade ?? ''} required/>}
    {(!item || reset) && <Field label="كلمة المرور" name="password" type="password" minLength={10} maxLength={120} autoComplete="new-password" required/>}
  </Form>;
}

function Links({ parent, close }) {
  const [revision, setRevision] = useState(0);
  const remove = useAction(async studentId => {
    await mutate('parentLink', { parentId: parent.id, studentId, remove: true });
    setRevision(value => value + 1);
  });
  return <Dialog title={`ربط الطلاب · ${parent.name}`} close={close}>
    <Form run={async form => {
      await mutate('parentLink', { parentId: parent.id, studentId: form.get('studentId') });
      setRevision(value => value + 1);
    }} submit="ربط الطالب">
      <Picker name="studentId" label="الطالب" filters={ [['role', 'student']] }/>
    </Form>
    <Notice error={remove.error}/>
    <List spec={{ path: `profiles/${parent.id}/children`, order: 'linkedAt' }} revision={revision} title="الطلاب المرتبطون"
      empty="لا يوجد طلاب مرتبطون بهذا الحساب." render={row => <Row key={row.id} title={row.name} subtitle={grades[row.grade]}>
        <Button secondary disabled={remove.busy} onClick={() => remove.perform(row.id)}>إزالة الرابط</Button>
      </Row>}/>
  </Dialog>;
}

export function Accounts({ me }) {
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [role, setRole] = useState('');
  return <>
    <List title="حسابات المستخدمين" spec={{ path: 'profiles', filters: role ? [['role', role]] : [] }} revision={revision}
      actions={<><Select aria-label="تصفية حسب الدور" options={roleOptions} value={role} placeholder="كل الأدوار" onChange={event => setRole(event.target.value)}/>
        <Button onClick={() => setDialog({ mode: 'create' })}><Plus size={18}/> حساب جديد</Button></>}
      empty="لا توجد حسابات تطابق التصفية."
      render={row => <Row key={row.id} title={row.name} icon={Users} subtitle={`${roles[row.role]} · ${row.username}${row.grade ? ` · ${grades[row.grade]}` : ''}`}>
        {row.role === 'parent' && <Button secondary onClick={() => setDialog({ item: row, mode: 'link' })}><Link2 size={16}/> الطلاب المرتبطون</Button>}
        {row.id !== me.id && <Button secondary onClick={() => setDialog({ item: row, mode: 'role' })}>تعديل الدور</Button>}
        <Button secondary onClick={() => setDialog({ item: row, mode: 'reset' })}>كلمة المرور</Button>
      </Row>}/>
    {dialog?.mode === 'link' ? <Links parent={dialog.item} close={() => setDialog(null)}/> : dialog &&
      <Dialog title={{ create: 'إنشاء حساب', role: 'تعديل الدور', reset: 'إعادة تعيين كلمة المرور' }[dialog.mode]} close={() => setDialog(null)}>
        <AccountForm {...dialog} done={() => { setDialog(null); setRevision(value => value + 1); }}/>
      </Dialog>}
  </>;
}

function GroupForm({ item, done }) {
  const [operationId] = useState(op);
  return <Form run={async form => {
    await mutate('saveGroup', { ...formValues(form), id: item?.id, grade: item?.grade ?? Number(form.get('grade')), operationId });
    done();
  }}>
    <Field label="اسم المجموعة" name="name" maxLength={100} defaultValue={item?.name} required/>
    {item ? <p>الصف {grades[item.grade]}</p> : <Select label="الصف" name="grade" options={gradeOptions} required/>}
    <Picker name="teacherId" label="المعلم المسند" assignment required={false} filters={ [['role', 'teacher']] } initial={item?.teacherId}/>
  </Form>;
}

function Enrollment({ group, item, student, done }) {
  const [operationId] = useState(op);
  const selectedGrade = group?.grade ?? item?.grade ?? student?.grade;
  return <Form run={async form => {
    await mutate('enroll', { groupId: group?.id ?? form.get('groupId'), studentId: student?.id ?? form.get('studentId'),
      requestId: item?.id, operationId });
    done();
  }} submit="حفظ التوزيع">
    {student ? <p>{student.name}</p> : <Picker name="studentId" label="حساب الطالب" filters={ [['role', 'student'], ['grade', selectedGrade]] } initial={item?.studentId}/>}
    {group ? <p>المجموعة · {group.name}</p> : <Picker name="groupId" label="المجموعة" path="groups"
      filters={ [['grade', selectedGrade]] } required={Boolean(item)} assignment={!item} initial={item?.groupId ?? student?.groupId}/>}
  </Form>;
}
export function Groups({ me }) {
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [group, setGroup] = useState(null);
  const admin = me.role === 'admin';
  const teacher = me.role === 'teacher';
  const done = () => { setDialog(null); setRevision(value => value + 1); };
  return <>
    <List title={teacher ? 'مجموعاتي' : 'المجموعات الدراسية'} spec={{ path: 'groups', filters: teacher ? [['teacherId', me.id]] : [] }} revision={revision}
      empty="لا توجد مجموعات حاليًا."
      actions={admin && <Button onClick={() => setDialog({ mode: 'group' })}><Plus size={18}/> مجموعة جديدة</Button>}
      render={row => <Row key={row.id} title={row.name} subtitle={`الصف ${grades[row.grade]}${row.teacherId ? '' : ' · بانتظار إسناد معلم'}`} icon={Users}>
        <Button secondary onClick={() => setGroup(row)}>الطلاب</Button>
        {admin && <Button secondary onClick={() => setDialog({ mode: 'group', item: row })}>تعديل الإسناد</Button>}
      </Row>}/>
    {group && <GroupRoster group={group} me={me} revision={revision} close={() => setGroup(null)} enroll={row => {
      setGroup(null);
      setDialog({ mode: 'enroll', group: row ? undefined : group, student: row });
    }}/>}
    {dialog && <Dialog close={() => setDialog(null)} title={dialog.mode === 'group' ? 'بيانات المجموعة' : 'توزيع الطالب'}>
      {dialog.mode === 'group' ? <GroupForm item={dialog.item} done={done}/> : <Enrollment {...dialog} done={done}/>}
    </Dialog>}
  </>;
}

function GroupRoster({ group, me, revision, close, enroll }) {
  const [student, setStudent] = useState(null);
  return <Dialog title={group.name} close={close}>
    {student ? <><Button secondary onClick={() => setStudent(null)}>العودة إلى الطلاب</Button>
      <TeacherAttendance group={group} student={student}/>
    </> : <List title="طلاب المجموعة" spec={{ path: `groups/${group.id}/students`, order: 'joinedAt' }}
      revision={revision} empty="لم يُوزّع أي طالب على هذه المجموعة."
      actions={me.role !== 'teacher' && <Button onClick={() => enroll()}>إضافة طالب</Button>}
      render={row => <Row key={row.id} title={row.name} icon={Users}>
        <Button secondary onClick={() => me.role === 'teacher' ? setStudent(row) : enroll(row)}>{me.role === 'teacher' ? 'الحضور والنتائج' : 'نقل أو إزالة'}</Button>
      </Row>}/>}
  </Dialog>;
}

function TeacherAttendance({ group, student }) {
  const [revision, setRevision] = useState(0);
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Aden', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return <>
    <Panel title={`تسجيل الحضور · ${student.name}`}>
      <Form run={async form => {
        await mutate('attendance', { ...formValues(form), slot: Number(form.get('slot')), groupId: group.id, studentId: student.id });
        setRevision(value => value + 1);
      }} className="inline-form" submit="حفظ الحضور">
        <Field type="date" name="date" label="تاريخ الحصة" defaultValue={date} required/>
        <Select label="الحصة" name="slot" defaultValue="1" options={[1, 2, 3, 4].map(value => [value, num(value)])} required/>
        <Select label="الحالة" name="status" options={ [['present', 'حاضر'], ['absent', 'غائب']] } required/>
      </Form>
    </Panel>
    <Monitoring student={student} groupId={group.id} revision={revision}/>
  </>;
}

function RegistrationForm({ item, done }) {
  const [operationId] = useState(op);
  return <Form run={async form => {
    await mutate('registration', { ...formValues(form), grade: Number(form.get('grade')), id: item?.id, operationId });
    done();
  }}>
    <Field label="اسم الطالب" name="name" maxLength={100} defaultValue={item?.name} required/>
    <Field label="وسيلة التواصل" name="contact" maxLength={120} defaultValue={item?.contact} required/>
    <Select label="الصف" name="grade" options={gradeOptions} defaultValue={item?.grade ?? ''} required/>
    <Select label="حالة الطلب" name="status" options={Object.entries(states).filter(([status]) => status !== 'enrolled' || item?.studentId)}
      defaultValue={item?.status ?? 'new'} required/>
    <Field label="ملاحظات"><textarea name="notes" maxLength={1000} defaultValue={item?.notes}/></Field>
  </Form>;
}

export function Registrations() {
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [status, setStatus] = useState('');
  const done = () => { setDialog(null); setRevision(value => value + 1); };
  return <>
    <List title="طلبات التسجيل" spec={{ path: 'registrations', filters: status ? [['status', status]] : [] }}
      revision={revision} empty="لا توجد طلبات تسجيل في هذه القائمة."
      actions={<><Select aria-label="تصفية حالة الطلب" options={Object.entries(states)} value={status} placeholder="جميع الحالات" onChange={event => setStatus(event.target.value)}/>
        <Button onClick={() => setDialog({ mode: 'edit' })}><Plus size={18}/> طلب جديد</Button></>}
      render={row => <Row key={row.id} title={row.name} subtitle={`الصف ${grades[row.grade]} · ${states[row.status]}`} icon={ClipboardList}>
        <Button secondary onClick={() => setDialog({ mode: 'edit', item: row })}>مراجعة الطلب</Button>
        <Button secondary onClick={() => setDialog({ mode: 'enroll', item: row })}>توزيع على مجموعة</Button>
      </Row>}/>
    {dialog && <Dialog close={() => setDialog(null)} title={dialog.mode === 'edit' ? 'بيانات طلب التسجيل' : 'تأكيد التحاق الطالب'}>
      {dialog.mode === 'edit' ? <RegistrationForm item={dialog.item} done={done}/> : <Enrollment item={dialog.item} done={done}/>}
    </Dialog>}
  </>;
}

function ContentForm({ selectedGrade, done }) {
  const [kind, setKind] = useState('video');
  const [questions, setQuestions] = useState([1]);
  const [operationId] = useState(op);
  return <Form submit="حفظ المسودة" run={async form => {
    await mutate('createContent', { ...formValues(form), operationId, grade: selectedGrade, type: kind,
      questions: kind === 'video' ? [] : questions.map(key => ({
        prompt: form.get(`prompt-${key}`), options: [0, 1, 2, 3].map(i => form.get(`option-${key}-${i}`)),
        answer: Number(form.get(`answer-${key}`)), explanation: form.get(`explanation-${key}`), model: form.get(`model-${key}`)
      })) });
    done();
  }}>
    <Select label="نوع المحتوى" options={Object.entries(types)} value={kind} onChange={event => setKind(event.target.value)} required/>
    <Field label="عنوان الدرس أو النشاط" name="title" required maxLength={160}/>
    <Field label="الوحدة" name="unit" required maxLength={120}/>
    <Field label="الوصف"><textarea name="description" maxLength={1500}/></Field>
    {kind === 'video' ? <>
      <Field label="رابط فيديو مباشر (اختياري)" name="externalUrl" type="url" maxLength={2000} placeholder="https://…"/>
      <p className="muted">يمكن رفع ملف الفيديو بعد حفظ المسودة عند ترك الرابط فارغًا.</p>
    </> : <>
      {questions.map((key, index) => <section className="question-editor" key={key}>
        <div className="panel-heading"><h3>السؤال {num(index + 1)}</h3>{questions.length > 1 &&
          <Button secondary onClick={() => setQuestions(items => items.filter(item => item !== key))}>حذف</Button>}</div>
        <Field label="نص السؤال" name={`prompt-${key}`} maxLength={450} required/>
        <div className="form-grid">{[0, 1, 2, 3].map(i => <Field key={i} label={`الخيار ${num(i + 1)}`} name={`option-${key}-${i}`} maxLength={200} required/>)}</div>
        <div className="form-grid">
          <Select label="الإجابة الصحيحة" name={`answer-${key}`} options={[0, 1, 2, 3].map(i => [i, `الخيار ${num(i + 1)}`])} required/>
          <Select label="مجسّم تفاعلي" name={`model-${key}`} placeholder="بلا مجسّم" options={ [['cube', 'مكعب']] }/>
        </div>
        <Field label="شرح الحل"><textarea name={`explanation-${key}`} maxLength={1000}/></Field>
      </section>)}
      <Button secondary disabled={questions.length === 30} onClick={() => setQuestions(items => [...items, Math.max(...items) + 1])}><Plus size={16}/> إضافة سؤال</Button>
    </>}
  </Form>;
}

export function ContentAdmin() {
  const [selectedGrade, setGrade] = useState(6);
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState(null);
  const refresh = () => { setDialog(null); setRevision(value => value + 1); };
  return <>
    <List title="محتوى الرياضيات" spec={{ path: `grades/${selectedGrade}/content` }} revision={revision}
      empty="لا يوجد محتوى لهذا الصف. أضف أول مسودة للبدء."
      actions={<><Select aria-label="الصف" options={gradeOptions} value={selectedGrade} required onChange={event => setGrade(Number(event.target.value) || 6)}/>
        <Button onClick={() => setDialog({ create: true })}><Plus size={18}/> محتوى جديد</Button></>}
      render={row => <Row key={row.id} title={row.title} subtitle={`${row.unit} · ${types[row.type]}`} icon={row.type === 'video' ? FileVideo : BookOpen}>
        <span className={`pill ${row.published ? 'positive' : ''}`}>{row.published ? 'منشور' : 'مسودة'}</span>
        {!row.published && row.type === 'video' && !row.externalUrl && <Button secondary onClick={() => setDialog({ row, upload: true })}>رفع فيديو</Button>}
        <Button secondary onClick={() => setDialog({ row })}>{row.published ? 'إلغاء النشر' : 'نشر'}</Button>
      </Row>}/>
    {dialog && <Dialog close={() => setDialog(null)}
      title={dialog.create ? `محتوى جديد · الصف ${grades[selectedGrade]}` : dialog.upload ? 'رفع فيديو' : dialog.row.title}>
      {dialog.create ? <ContentForm selectedGrade={selectedGrade} done={refresh}/> : dialog.upload ?
        <Form run={async form => { await uploadVideo(dialog.row.grade, dialog.row.id, form.get('file')); refresh(); }} submit="رفع الملف">
          <Field label="ملف MP4 أو WebM حتى ٣٠ ميغابايت" name="file" type="file" accept="video/mp4,video/webm" required/>
        </Form> :
        <Form run={async () => { await mutate('publishContent', { id: dialog.row.id, grade: dialog.row.grade, published: !dialog.row.published }); refresh(); }}
          submit={dialog.row.published ? 'إلغاء النشر' : 'تأكيد النشر'}>
          <p>{dialog.row.published ? 'سيُخفى هذا المحتوى عن الطلاب.' : 'أكّد مطابقة المحتوى للمنهج اليمني قبل إتاحته للطلاب.'}</p>
        </Form>}
    </Dialog>}
  </>;
}
