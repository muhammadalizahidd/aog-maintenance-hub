import { ArrowDown, ArrowRight, Check, CircleCheck, FileUp, Lock, LogIn, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'react-router';
import { EXAMPLE_REVISION, TASK_STATUS, type TaskStatus } from '@mp/shared';
import { Logo } from '../components/Logo.tsx';
import { MobileLink } from '../components/mobile.tsx';
import { SignInDialog } from '../components/SignInDialog.tsx';
import { ThemeMenu } from '../components/ThemeMenu.tsx';
import { Badge, FlagBadge, Status } from '../components/ui.tsx';

const LINKS = [['#revision', 'Revision check'], ['#job', 'One job'], ['#assistant', 'The assistant']];
const wide = 'mx-auto w-full max-w-[1320px] px-5 md:px-10';

/** The public front page. Every sign-in button opens the same pop-up. */
export function SignIn() {
  // A saved link opened while signed out goes straight to sign-in, then on to that link.
  const { pathname, search } = useLocation(), deep = pathname !== '/', [open, setOpen] = useState(deep), signIn = () => setOpen(true);
  return (
    <>
      <header className="on-dark safe-top sticky top-0 z-40 bg-frame text-white">
        <div className={`${wide} flex h-[68px] items-center gap-3 md:gap-8`}><a href="#top" className="shrink-0 rounded-md"><Logo /></a>
          <nav aria-label="On this page" className="ml-auto flex gap-7 text-[15px] font-medium max-lg:hidden">{LINKS.map(([h, l]) => <a key={h} href={h} className="rounded underline-offset-4 hover:underline">{l}</a>)}</nav>
          <ThemeMenu className="btn btn-icon text-white! hover:bg-white/10! max-lg:ml-auto lg:-mr-5 max-sm:hidden" />
          <MobileLink className="btn btn-ghost h-10 px-4 text-base max-lg:text-sm md:-mr-5" />
          <button type="button" className="btn btn-invert h-10 px-4 text-base max-sm:ml-auto max-md:px-3 max-md:text-sm" onClick={signIn}><LogIn size={16} aria-hidden />Sign in</button></div>
      </header>
      <main id="top">
        <section className="on-dark relative overflow-hidden lacquer text-white">
          <div className={`${wide} grid min-h-[min(calc(100dvh-68px),860px)] items-center gap-x-6 md:grid-cols-[minmax(0,1.22fr)_minmax(0,1fr)]`}>
            <div className="relative z-10 pt-10 pb-10 md:pb-16">
              <h1 className="display text-[clamp(44px,min(7vw,13vh),100px)]">From due item <br className="max-md:hidden" />to closed <br className="max-md:hidden" />work pack</h1>
              <p className="mt-7 max-w-[46ch] text-[17px] leading-7 text-white/90">Plan aircraft maintenance, record the evidence, sign it and check it in one place. When a procedure changes, every task that relies on it is found.</p>
              <div className="mt-8 flex flex-wrap gap-3"><button type="button" className="btn btn-invert btn-lg" onClick={signIn}>Open the system<ArrowRight size={18} aria-hidden /></button><a href="#revision" className="btn btn-ghost btn-lg">See a revision land<ArrowDown size={18} aria-hidden /></a></div>
            </div>
            <div className="relative self-stretch max-md:h-[380px]"><img src="/parts/engine.webp" width="1400" height="1400" fetchPriority="high" alt="Jet engine with a polished intake, seen from the front" className="absolute top-1/2 left-[-4%] h-auto w-[124%] max-w-none -translate-y-1/2 drop-shadow-[0_36px_44px_rgb(0_0_0/0.38)] max-md:left-1/2 max-md:h-[112%] max-md:w-auto max-md:-translate-x-1/2" /></div>
          </div>
        </section>
        <Revision />
        <Job />
        <section id="assistant" className="border-t border-line bg-surface py-20 md:py-28">
          <div className={wide}>
            <h2 className="display max-w-[14ch] text-[clamp(38px,5vw,68px)]">The assistant drafts. People decide.</h2>
            <div className="mt-12 grid gap-x-16 gap-y-10 md:grid-cols-2">{([['It does this', ['Finds missing details in a work pack', 'Quotes approved procedures, with the document, revision and section', 'Explains what changed in a revision and which tasks it affects', 'Drafts shift handovers and review summaries for people to edit'], true], ['It never does this', ['Sign a task', 'Release a work pack', 'Close a work pack', 'Decide whether an aircraft is fit to fly'], false]] as const).map(([t, list, ok]) => (
              <div key={t}><h3 className="serif text-[26px] leading-8">{t}</h3><ul className="mt-4 text-[17px] leading-6">{list.map((x) => <li key={x} className="flex gap-3.5 border-t border-line py-4">{ok ? <Check size={20} className="mt-0.5 shrink-0 text-green" aria-hidden /> : <X size={20} className="mt-0.5 shrink-0 text-red" aria-hidden />}{x}</li>)}</ul></div>))}</div>
            <p className="mt-6 text-[15px] text-muted">The assistant works from fixed rules and text search across your approved documents. It is not a language model.</p>
          </div>
        </section>
        <section className="relative overflow-hidden champagne py-20 md:py-28">
          <img src="/parts/propeller.webp" width="1800" height="1457" alt="" loading="lazy" className="pointer-events-none absolute top-1/2 right-[-6%] h-[128%] w-auto max-w-none -translate-y-1/2 max-lg:hidden" />
          <div className={`${wide} relative`}><h2 className="display max-w-[13ch] text-[clamp(38px,5vw,68px)]">See what needs you today</h2><p className="mt-5 max-w-[44ch] text-[17px] leading-7">Choose your name and go straight to your dashboard.</p><button type="button" className="btn btn-primary btn-lg mt-8" onClick={signIn}>Open the system<ArrowRight size={18} aria-hidden /></button></div>
        </section>
      </main>
      <footer className="on-dark lacquer py-7 text-sm text-white/90"><div className={`${wide} flex flex-wrap items-center justify-between gap-x-8 gap-y-3`}><Logo className="text-white" /><p>Not a technical logbook or a certified maintenance release system.</p></div></footer>
      {open && <SignInDialog onClose={() => setOpen(false)} to={deep ? pathname + search : undefined} />}
    </>
  );
}

/** The three example tasks that rely on the changed section, and where each one sits on the gear. */
const TASKS: { key: string; title: string; status: TaskStatus; at: string; line: string }[] = [
  { key: 'attach', title: 'Main landing gear attachment inspection', status: 'signed', at: 'Attachment points', line: 'top-[29%] right-[77%]' },
  { key: 'torque', title: 'Main gear torque link check', status: 'not_started', at: 'Torque links', line: 'top-[52%] left-[80%]' },
  { key: 'brake', title: 'Brake wear check', status: 'in_progress', at: 'Brake discs', line: 'top-[90%] left-[76%]' },
];
/** The current wording, with the words that revision 15 removes and adds. */
const WORDING: [kind: '' | 'del' | 'ins', text: string][] = [
  ['', 'Clean the gear attachment points and examine them for cracks, corrosion and loose fasteners. '], ['ins', 'Examine the attachment points again after the aircraft has settled for ten minutes. '],
  ['', 'Measure brake disc wear at three points and record the lowest value. Replace the brake pack if any value is below '], ['del', '3.5'], ['ins', ' 4.0'], ['', ' units. Check the torque link pins for play and record the result.'],
];
function Revision() {
  const [live, setLive] = useState(false), [done, setDone] = useState<string[]>([]), left = TASKS.length - done.length, open = live && left > 0;
  const cell = 'border-r border-b border-control/50 px-4 py-2.5';
  return (
    <section id="revision" className="py-20 md:py-28">
      <div className={wide}>
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5"><h2 className="display max-w-[15ch] text-[clamp(38px,5vw,68px)]">One procedure changes. Three tasks need another look.</h2><p className="max-w-[40ch] text-[17px] leading-7 text-muted">Publish the revision and see which work relies on the changed section. The pack stays open until a person has dealt with each task.</p></div>
        <div className="mt-12 grid overflow-hidden rounded-xl lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
          <div className="flex flex-col on-dark justify-center lacquer p-5 md:p-10">
            <article className="bg-surface p-5 text-ink shadow-float md:p-7" aria-label="Example procedure">
              <dl className="grid grid-cols-2 border-t border-l border-control/50">
                <div className={`${cell} col-span-2`}><dt className="label">Document</dt><dd className="serif text-[24px] leading-8">Merrow 180 landing gear</dd></div>
                <div className={cell}><dt className="label">Number and section</dt><dd className="ref font-medium">{EXAMPLE_REVISION.document}, <span className="whitespace-nowrap">{EXAMPLE_REVISION.section}</span></dd></div>
                <div className={`${cell} transition-colors duration-300 ${live ? 'bg-amber-tint' : ''}`}><dt className="label">Revision</dt><dd className="font-medium" aria-live="polite">{live ? `${EXAMPLE_REVISION.revision}, just published` : '14, current'}</dd></div>
              </dl>
              <p className="mt-5 text-[15px] leading-[25px]">{WORDING.map(([k, t]) => k === 'ins' ? live && <ins key={t} className="fade-in rounded-[3px] bg-green-tint px-0.5 text-green no-underline">{t}</ins> : k === 'del' && live ? <del key={t} className="rounded-[3px] bg-red-tint px-0.5 text-red">{t}</del> : <span key={t}>{t}</span>)}</p>
            </article>
            <div className="mt-6 flex flex-wrap items-center gap-3">{live ? <button key="again" className="btn btn-ghost btn-lg" onClick={() => { setLive(false); setDone([]); }}><RotateCcw size={17} aria-hidden />Start again</button> : <button key="publish" className="btn btn-invert btn-lg" onClick={() => setLive(true)}><FileUp size={18} aria-hidden />Publish revision {EXAMPLE_REVISION.revision}</button>}<p className="text-[15px] text-white/90">{live ? 'Two edits to the wording, marked above.' : 'An example. Nothing is saved.'}</p></div>
          </div>
          <div className="relative flex min-h-[560px] items-center justify-center overflow-hidden plinth" aria-hidden="true">
            <div className="relative aspect-[5/6] h-[540px] sm:translate-x-6 max-sm:h-[440px]"><img src="/gear/base.webp" alt="" loading="lazy" className="absolute inset-0 size-full" />
              {TASKS.map((t, i) => <img key={t.key} src={`/gear/${t.key}.webp`} alt="" loading="lazy" className="absolute inset-0 size-full transition-opacity duration-500 ease-out" style={{ opacity: live && !done.includes(t.key) ? 1 : 0, transitionDelay: open && !done.length ? `${i * 160}ms` : '0ms' }} />)}
              <svg viewBox="0 0 100 120" className={`absolute inset-0 size-full overflow-visible stroke-frame transition-opacity duration-500 max-sm:hidden lg:max-xl:hidden ${live ? '' : 'opacity-0'}`} fill="none" strokeWidth=".35"><path d="M19 34.8 29 20M80 65.5 60 80M79 108 63 98" /></svg>
              {TASKS.map((t, i) => { const on = live && !done.includes(t.key); return <span key={t.key} className={`absolute ${t.line} flex items-center gap-2 rounded-md px-3 py-1.5 text-[14px] font-medium whitespace-nowrap transition-[background-color,color,opacity] duration-500 ease-out max-sm:hidden lg:max-xl:hidden ${on ? 'bg-surface text-amber shadow-sheet' : live ? 'bg-surface text-green shadow-sheet' : 'bg-surface text-ink opacity-0'}`} style={{ transitionDelay: on && !done.length ? `${i * 160}ms` : '0ms' }}>{on ? <TriangleAlert size={14} /> : <Check size={15} />}{t.at}</span>; })}
            </div>
          </div>
          <div className="border-line bg-surface max-lg:border-x max-lg:border-b lg:col-span-2 lg:rounded-b-xl lg:border">
            <ul>{TASKS.map((t) => { const flag = live && !done.includes(t.key); return <li key={t.key} className="flex min-h-[68px] flex-wrap items-center sm:flex-nowrap gap-x-4 gap-y-2 border-b border-line px-5 py-3 md:px-10"><span className="min-w-0 flex-1 basis-64 text-[17px] leading-6 font-medium">{t.title}</span>{flag && <FlagBadge />}{live && !flag && <Badge tone="green">Resolved</Badge>}<Status of={TASK_STATUS} value={t.status} /><span className="flex w-36 shrink-0 sm:justify-end">{flag && <button className="btn" onClick={() => setDone([...done, t.key])} aria-label={`Record outcome for ${t.title}`}>Record outcome</button>}</span></li>; })}</ul>
            <p role="status" className={`flex items-center gap-3 px-5 py-5 text-[17px] font-medium md:px-10 ${open ? 'text-amber' : live ? 'text-green' : 'text-muted'}`}>{open ? <><Lock size={19} aria-hidden />WP-1042 cannot close. {left} {left === 1 ? 'task needs' : 'tasks need'} review.</> : live ? <><CircleCheck size={19} aria-hidden />Every task is resolved. The revision no longer holds WP-1042 open.</> : <>Work pack WP-1042 has three tasks that use this section.</>}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  { key: 'plan', title: 'Plan', text: 'Choose what is due on one aircraft and turn it into a work pack. Missing details are listed before release.', alt: 'The due list, with aircraft, limits, due dates and status', phone: 'the due list' },
  { key: 'carry-out', title: 'Carry out', text: 'Assign people with the right skill. They complete steps, record hours and attach forms.', alt: 'The progress board, with tasks in columns by status', phone: 'the tasks for one technician' },
  { key: 'sign', title: 'Sign', text: 'A qualified engineer reviews the evidence and signs each task in person.', alt: 'A completed task with its evidence, ready for an engineer to sign', phone: 'a completed task, ready to sign' },
  { key: 'review', title: 'Review', text: 'QA sees every closure check, returns the pack with findings or closes it.', alt: 'A work pack with its closure checks, ready for a QA decision', phone: 'a work pack with its closure checks' },
];
function Job() {
  const [at, setAt] = useState(0);
  return (
    <section id="job" className="border-t border-line bg-surface py-20 md:py-28">
      <div className={wide}>
        <h2 className="display max-w-[13ch] text-[clamp(38px,5vw,68px)]">Follow one job, start to finish</h2>
        <div className="mt-12 grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)]">
          <ol className="border-b border-line">{STEPS.map((s, i) => <li key={s.key} className="border-t border-line"><button aria-expanded={i === at} onClick={() => setAt(i)} className={`w-full py-4 text-left serif text-[30px] leading-9 transition-colors duration-150 ${i === at ? 'text-primary' : 'text-muted hover:text-ink'}`}>{s.title}</button>{i === at && <p className="fade-in -mt-1 pb-5 text-[15px] leading-6">{s.text}</p>}</li>)}</ol>
          <div className="overflow-hidden rounded-lg border border-line shadow-float md:hidden max-md:mx-auto max-md:w-[min(300px,100%)] max-md:rounded-[26px] max-md:border-[6px] max-md:border-frame"><img key={at} src={`/screens/phone-${STEPS[at]!.key}.webp`} width="780" height="1400" loading="lazy" alt={`On a phone: ${STEPS[at]!.phone}`} className="fade-in block h-auto w-full" /></div>
          <div className="overflow-hidden rounded-lg border border-line shadow-float max-md:hidden"><img key={at} src={`/screens/${STEPS[at]!.key}.webp`} width="1920" height="1080" loading="lazy" alt={STEPS[at]!.alt} className="fade-in block h-auto w-full" /></div>
        </div>
      </div>
    </section>
  );
}
