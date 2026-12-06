import React, { useEffect, useState } from 'react';
import { BookOpen, CalendarDays, CirclePlay, ClipboardCheck, ListChecks, Trophy, Users } from 'lucide-react';
import { fetchOne, mutate, progress, readVideo } from './firebase.js';
import { Button, Dialog, Empty, Form, List, Loading, Notice, Panel, Row, Select, grades, num, types } from './ui.jsx';

const icons = { video: CirclePlay, exercise: ListChecks, exam: ClipboardCheck };
function dateLabel(value) {
  return value ? new Intl.DateTimeFormat('ar-YE', { dateStyle: 'medium', timeZone: 'Asia/Aden' }).format(value.toDate()) : '';
}

function Cube() {
  const [angle, setAngle] = useState(35);
  return <div className="model">
    <div className="cube-view" aria-hidden="true"><div className="cube" style={{ transform: `rotateX(-22deg) rotateY(${angle}deg)` }}>
      {['front', 'back', 'right', 'left', 'top', 'bottom'].map((face, index) => <span key={face} className={face}>{num(index + 1)}</span>)}
    </div></div>
    <label>دوّر المكعب <input type="range" min="0" max="360" value={angle} onChange={event => setAngle(Number(event.target.value))}/></label>
  </div>;
}

function Recording({ item }) {
  const [video, setVideo] = useState(item.externalUrl ? { url: item.externalUrl } : { loading: true });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (item.externalUrl) return;
    let active = true;
    let url;
    readVideo(item.grade, item.id).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setVideo({ url });
    }).catch(error => { if (active) setVideo({ error }); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [item]);
  if (video.loading) return <Loading label="جارٍ تجهيز الفيديو…"/>;
  return <><Notice error={video.error}/>
    {video.url && <video className="video" src={video.url} controls playsInline preload="metadata" onError={() => setFailed(true)}/>}
    {failed && <Notice error={new Error('تعذّر تشغيل التسجيل. تحقّق من الرابط أو أبلغ الإدارة.')}/>}
  </>;
}

function ResultReview({ review }) {
  return <div className="review">
    {review.map((item, i) => <article key={i} className="review-question">
      <span className={`pill ${item.success ? 'positive' : 'negative'}`}>{item.success ? 'صحيح' : 'غير صحيح'}</span>
      <h3>{item.prompt}</h3><p>إجابتك · {item.selected}</p><p>الإجابة الصحيحة · {item.correct}</p>
      {item.explanation && <p className="explanation">{item.explanation}</p>}
    </article>)}
  </div>;
}
function Activity({ item, studentId }) {
  const [result, setResult] = useState({ loading: true });
  useEffect(() => {
    let live = true;
    fetchOne(`profiles/${studentId}/reviews/${item.id}`).then(value => { if (live) setResult(value); })
      .catch(error => { if (live) setResult(error.code ? { error } : {}); });
    return () => { live = false; };
  }, [studentId, item.id]);
  if (result.loading) return <Loading/>;
  if (result.error) return <Notice error={result.error}/>;
  if (result.review) {
    return <><div className="score"><Trophy size={23}/> النتيجة {num(result.review.filter(item => item.success).length)} من {num(result.review.length)}</div><ResultReview review={result.review}/></>;
  }
  return <Form submit="تسليم الإجابات" run={async form => {
    const outcome = await mutate('submit', { id: item.id, answers: item.questions.map((_, index) => Number(form.get(`question-${index}`))) });
    if (outcome.review) setResult(outcome);
    else setResult(await fetchOne(`profiles/${studentId}/reviews/${item.id}`));
  }}>
    <p className="muted">سلّم الإجابات بعد مراجعتها. يمكنك الرجوع إلى النتيجة وشرح الحل بعد التسليم.</p>
    {item.questions.map((question, index) => <fieldset className="question" key={index}>
      <legend>{num(index + 1)}. {question.prompt}</legend>
      {question.model === 'cube' && <Cube/>}
      {question.options.map((option, optionIndex) => <label className="answer" key={optionIndex}>
        <input type="radio" name={`question-${index}`} value={optionIndex} required/> {option}
      </label>)}
    </fieldset>)}
  </Form>;
}

export function Curriculum({ me }) {
  const [type, setType] = useState('');
  const [item, setItem] = useState(null);
  return <>
    <List title={`رياضيات الصف ${grades[me.grade]}`}
      spec={{ path: `grades/${me.grade}/content`, filters: [['published', true], ['grade', me.grade], ...(type ? [['type', type]] : [])] }}
      empty="لم يُنشر محتوى يطابق هذا الاختيار بعد."
      actions={<Select aria-label="نوع المحتوى" placeholder="كل المحتوى" options={Object.entries(types)} value={type} onChange={event => setType(event.target.value)}/>}
      layout="content-grid" render={row => <ContentCard key={row.id} item={row} open={() => setItem(row)}/>}/>
    {item && <Dialog title={item.title} close={() => setItem(null)}>
      <p className="muted">{item.unit} · {types[item.type]}</p>
      {item.description && <p>{item.description}</p>}
      {item.type === 'video' ? <Recording item={item}/> : <Activity item={item} studentId={me.id}/>}
    </Dialog>}
  </>;
}

function ContentCard({ item, open }) {
  const Icon = icons[item.type] ?? BookOpen;
  return <article className="content-card">
    <div className="tile-icon"><Icon size={22}/></div>
    <span className="muted">{item.unit} · {types[item.type]}</span>
    <h3>{item.title}</h3>
    {item.description && <p>{item.description}</p>}
    <Button secondary onClick={open}>{item.type === 'video' ? 'مشاهدة الشرح' : 'فتح النشاط'}</Button>
  </article>;
}

function ReviewDialog({ row, student, close }) {
  const [data, setData] = useState({ loading: true });
  useEffect(() => {
    let live = true;
    fetchOne(`profiles/${student.id}/reviews/${row.id}`).then(value => { if (live) setData(value); })
      .catch(error => { if (live) setData({ error }); });
    return () => { live = false; };
  }, [row.id, student.id]);
  return <Dialog title={row.title} close={close}>
    <div className="score"><Trophy size={22}/> النتيجة {num(row.score)} من {num(row.total)}</div>
    {data.loading ? <Loading/> : data.error ? <Notice error={data.error}/> : <ResultReview review={data.review}/>}
  </Dialog>;
}

export function Monitoring({ student, groupId, revision, showSolutions = false }) {
  const [metrics, setMetrics] = useState({ loading: true });
  const [retry, setRetry] = useState(0);
  const [attempt, setAttempt] = useState(null);
  useEffect(() => {
    let active = true;
    setMetrics({ loading: true });
    progress(student.id).then(values => { if (active) setMetrics(values); })
      .catch(error => { if (active) setMetrics({ error }); });
    return () => { active = false; };
  }, [student.id, revision, retry]);
  return <>
    <Panel title="الأنشطة المكتملة والمتبقية">
      {metrics.loading ? <Loading/> : metrics.error ? <>
        <Notice error={metrics.error}/><Button secondary onClick={() => setRetry(value => value + 1)}>إعادة المحاولة</Button>
      </> : <div className="metrics">
        {['exercise', 'exam'].map(type => <div className="metric" key={type}>
          <span>{type === 'exercise' ? 'التمارين' : 'نماذج الاختبارات'}</span>
          <strong>{num(metrics[type].completed)} <small>مكتمل</small></strong>
          <span>{num(metrics[type].remaining)} متبقٍ من {num(metrics[type].total)}</span>
        </div>)}
      </div>}
    </Panel>
    <List title="سجل الحضور" spec={{ path: `profiles/${student.id}/attendance`, order: 'date', filters: groupId ? [['groupId', groupId]] : [] }}
      revision={revision} empty="لا توجد سجلات حضور بعد."
      render={row => <Row key={row.id} title={row.date.split('-').reverse().map(part => num(Number(part))).join('/')}
        subtitle={`${row.groupName} · الحصة ${num(row.slot)}`} icon={CalendarDays}>
        <span className={`pill ${row.status === 'present' ? 'positive' : 'negative'}`}>{row.status === 'present' ? 'حاضر' : 'غائب'}</span>
      </Row>}/>
    <List title="نتائج الأنشطة" spec={{ path: `profiles/${student.id}/attempts`, order: 'completedAt' }}
      empty="لم تُسلّم أي إجابات بعد." revision={revision}
      render={row => <Row key={row.id} title={row.title} subtitle={`${types[row.type]} · ${dateLabel(row.completedAt)}`} icon={Trophy}>
        <span className="pill positive">{num(row.score)} من {num(row.total)}</span>
        {showSolutions && <Button secondary onClick={() => setAttempt(row)}>مراجعة الحل</Button>}
      </Row>}/>
    {attempt && <ReviewDialog row={attempt} student={student} close={() => setAttempt(null)}/>}
  </>;
}

export function ParentView({ me }) {
  const [student, setStudent] = useState(null);
  if (student) return <>
    <Panel title={student.name} actions={<Button secondary onClick={() => setStudent(null)}>كل الطلاب المرتبطين</Button>}>
      <span className="muted">الصف {grades[student.grade]}</span>
    </Panel>
    <Monitoring student={student}/>
  </>;
  return <List title="الطلاب المرتبطون" spec={{ path: `profiles/${me.id}/children`, order: 'linkedAt' }}
    empty="لم تربط الإدارة حسابك بأي طالب بعد." render={row => <Row key={row.id} title={row.name} subtitle={`الصف ${grades[row.grade]}`} icon={Users}>
      <Button secondary onClick={() => setStudent(row)}>عرض المتابعة</Button>
    </Row>}/>;
}
