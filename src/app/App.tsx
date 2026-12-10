import {programStage} from '../domain/programs';
import {SharedControlsContext} from './ProjectControlsContext';
import {SharedSaveStatus} from './SharedSaveStatus';
import {ResponsiveSidebar} from '../components/ResponsiveSidebar';
import {useAutomationCenter} from '../features/automation/useAutomationCenter';
import {automationAlerts,type FollowUpAlert} from '../domain/automation';
import {catalogFor,incorporateProjectPlan,proposeProjectPlan,methodsForMacro} from '../domain/alignment';
import {validateProjectLinks,hasMacro,hasMethodology} from '../domain/portfolio';
import {deriveStageFromActivities} from '../domain/activityProgress';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, BarChart3, ChevronDown, CircleHelp, ClipboardCheck, ClipboardList, ListTodo, PanelLeftClose, PanelLeftOpen, Database, FolderKanban, Gauge, Plus, ShieldAlert, UsersRound, Target, UserRoundCog } from 'lucide-react';
import type { GraphSettings, PerformanceIndicator, Project, RaidItem, Stage, Task, TeamMember, Workspace } from '../domain/model';
import { createStages, migrateExistingProject } from '../domain/methodologies';
import { ErrorBanner, Toast } from '../components/ui';
import { useSharedWorkspace } from './useSharedWorkspace';
import { WorkItemDrawerProvider, type WorkItemRef } from './WorkItemDrawerContext';
import { DEMO_WORKSPACE } from '../data/demo';
import { createEmptyWorkspace } from '../data/storage';
import { importCsv, importJson } from '../data/exchange';
import {FirstRunWelcome} from './FirstRunWelcome';
import {AnimalAvatar} from '../components/pd/Animal';
import {ContextHelp} from './ContextHelp';
import { SidebarNav, type NavItem } from '../components/SidebarNav';
import {NotificationBell} from './NotificationBell';
import {GlobalSearch} from './GlobalSearch';
import {canSeeModule,defaultPageForRole} from './roleNavigation';
import {session,type CurrentUser} from '../data/processoneApi';

const ValidationPage = lazy(() => import('../features/validation/ValidationPage').then(module => ({default:module.ValidationPage})));
const ProfilePage = lazy(() => import('../features/users/ProfilePage').then(module => ({ default: module.ProfilePage })));
const WorkItemDrawer = lazy(() => import('../features/tasks/WorkItemDrawer').then(module => ({ default: module.WorkItemDrawer })));
const MyWorkPage = lazy(() => import('../features/tasks/MyWorkPage').then(module => ({ default: module.MyWorkPage })));
const AuditPage = lazy(() => import('../features/audit/AuditPage').then((module) => ({ default: module.AuditPage })));
const InitiativesPage = lazy(() => import('../features/initiatives/InitiativesPage').then((module) => ({ default: module.InitiativesPage })));
const UsersPage = lazy(() => import('../features/users/UsersPage').then((module) => ({ default: module.UsersPage })));
const Dashboard = lazy(() => import('../features/dashboard/Dashboard').then((module) => ({ default: module.Dashboard })));
const ProjectsPage = lazy(() => import('../features/projects/ProjectsPage').then((module) => ({ default: module.ProjectsPage })));
const TasksPage = lazy(() => import('../features/tasks/TasksPage').then((module) => ({ default: module.TasksPage })));
const TeamPage = lazy(() => import('../features/team/TeamPage').then((module) => ({ default: module.TeamPage })));
const RaidPage = lazy(() => import('../features/raid/RaidPage').then((module) => ({ default: module.RaidPage })));
const ReportsPage = lazy(() => import('../features/reports/ReportsPage').then((module) => ({ default: module.ReportsPage })));
const DataPage = lazy(() => import('../features/data/DataPage').then((module) => ({ default: module.DataPage })));
const AutomationPage = lazy(() => import('../features/automation/AutomationPage').then((module) => ({ default: module.AutomationPage })));
const GovernancePage = lazy(() => import('../features/governance/GovernancePage').then((module) => ({ default: module.GovernancePage })));
const IntegrationsPage = lazy(() => import('../features/integrations/IntegrationsPage').then((module) => ({ default: module.IntegrationsPage })));

const NAV = [
  { id: 'dashboard', label: 'Panel ejecutivo', icon: Gauge, group: 'Espacio de trabajo' },
  { id: 'iniciativas', label: 'Metodología e iniciativas', icon: Target },
  { id: 'proyectos', label: 'Proyectos', icon: FolderKanban },
  { id: 'mi-trabajo', label: 'Mi trabajo', icon: ListTodo },
  { id: 'tareas', label: 'Tareas del equipo', icon: ClipboardList, count: 'tasks' },
  { id: 'equipo', label: 'Equipo y capacidad', icon: UsersRound },
  { id: 'raid', label: 'Riesgos', icon: ShieldAlert, count: 'raid' },
  { id: 'perfil', label: 'Mi perfil', icon: UserRoundCog },
  { id: 'reportes', label: 'KPIs y reportes', icon: BarChart3, group: 'Control y configuración' },
  { id: 'validacion', label: 'Validación integral', icon: ClipboardCheck },
  { id: 'gobierno', label: 'Gobierno y autorizaciones', icon: ShieldAlert },
  { id: 'datos', label: 'Datos e intercambio', icon: Database },
  { id: 'usuarios', label: 'Usuarios y perfiles', icon: UserRoundCog },
  { id: 'auditoria', label: 'Historial de cambios', icon: ShieldAlert },
  { id: 'automatizacion', label: 'Automatización y alertas', icon: Gauge },
  { id: 'integraciones', label: 'Microsoft 365', icon: ArrowLeftRight },
] as const;
const PAGE_TITLES: Record<string, { eyebrow: string; title: string }> = {
  dashboard: { eyebrow: 'PROCESSONE / PROCESOS DE NEGOCIO', title: 'Panel ejecutivo' },
  proyectos: { eyebrow: 'PORTAFOLIO / INICIATIVAS', title: 'Gestión de proyectos' },
  iniciativas: { eyebrow: 'ESTRATEGIA / OBJETIVOS', title: 'Metodología e iniciativas' },
  usuarios: { eyebrow: 'ADMINISTRACIÓN / IDENTIDAD', title: 'Usuarios y perfiles' },
  auditoria: { eyebrow: 'ADMINISTRACIÓN / AUDITORÍA', title: 'Historial de cambios' },
  perfil: { eyebrow: 'CUENTA / PERSONALIZACIÓN', title: 'Mi perfil' },
  'mi-trabajo': { eyebrow: 'EJECUCIÓN / PERSONAL', title: 'Mi trabajo' },
  tareas: { eyebrow: 'EJECUCIÓN / TRABAJO DEL EQUIPO', title: 'Gestión de tareas del equipo' },
  equipo: { eyebrow: 'RECURSOS / DISPONIBILIDAD', title: 'Equipo y capacidad' },
  raid: { eyebrow: 'GOBIERNO / REGISTRO RAID', title: 'Riesgos y decisiones' },
  reportes: { eyebrow: 'SEGUIMIENTO / RESULTADOS', title: 'KPIs y reportes' },
  metodologias: { eyebrow: 'CONSULTORÍA / METODOLOGÍAS', title: 'Catálogo metodológico' },
  gobierno: { eyebrow: 'GOBIERNO / AUTORIZACIONES', title: 'Gobierno y autorizaciones' },
  datos: { eyebrow: 'ADMINISTRACIÓN / RESPALDOS', title: 'Datos e intercambio' },
  automatizacion: { eyebrow: 'SEGUIMIENTO / AUTOMATIZACIÓN LOCAL', title: 'Automatización y alertas' },
  validacion: {eyebrow:'CONTROL / VALIDACIÓN INTEGRAL',title:'Validación integral'},
  integraciones: { eyebrow: 'CONECTORES / MICROSOFT GRAPH', title: 'Integraciones Microsoft 365' },
};

export function App({sessionControls}:{sessionControls?:import('react').ReactNode}={}) {
  const { workspace, update, replace, storageError, loading, saveStatus, lastSavedAt, syncWarning, reload } = useSharedWorkspace();
  const [page, setPage] = useState('dashboard');
  const [drawerRef, setDrawerRef] = useState<WorkItemRef | null>(null);
  const closeDrawer = useCallback(() => setDrawerRef(null), []);
  const [navCollapsed, setNavCollapsed] = useState(() => { try { return localStorage.getItem('po-nav-collapsed-v1') === '1'; } catch { return false; } });
  const toggleNav = () => setNavCollapsed((v) => { const n = !v; try { localStorage.setItem('po-nav-collapsed-v1', n ? '1' : '0'); } catch { /* sin almacenamiento */ } return n; });
  const [authenticatedUser,setAuthenticatedUser]=useState<CurrentUser|null>(null);
  useEffect(()=>{void session().then(user=>{setAuthenticatedUser(user);setPage(defaultPageForRole(user.role));}).catch(()=>{});},[]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [pendingExistingTask,setPendingExistingTask]=useState<string|null>(null);
  const [pendingGovernance,setPendingGovernance]=useState<string|null>(null);
  const automation=useAutomationCenter(workspace,authenticatedUser);
  const [pendingNewProject, setPendingNewProject] = useState(false);
  const [pendingTask, setPendingTask] = useState<{ projectId: string; stageId: string } | null>(null);
  const [pendingRaidProject, setPendingRaidProject] = useState<string | undefined>();
  const [toastMessage, setToastMessage] = useState('');
  const [now, setNow] = useState(Date.now());
  const [clockOwner, setClockOwner] = useState('Equipo');
  const [viewerId, setViewerId] = useState(() => localStorage.getItem('itm-local-viewer-v1') || '');
  const viewer = workspace.members.find((member) => member.id === viewerId);
  const viewerName = viewer?.name || '';
  const viewerRole = viewer?.role || '';
  const flash = useCallback((message: string) => setToastMessage(message), []);

  useEffect(() => {
    if (!workspace.tasks.some((task) => task.timerStartedAt)) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [workspace.tasks]);

  const navigate = useCallback((next: string) => { if(authenticatedUser&&!canSeeModule(authenticatedUser.role,next)){flash('Tu perfil no tiene acceso a esta sección.');return;} setPage(next); setSelectedProjectId(null); setDrawerRef(null); window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth' }); }, [authenticatedUser,flash]);
  const openProject = useCallback((id: string) => { setSelectedProjectId(id); setPage('proyectos'); window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth' }); }, []);

  const openAutomationAlert=(a:FollowUpAlert)=>{if(a.governanceId){setPendingGovernance(a.governanceId);navigate('gobierno')}else if(a.taskId){setPendingExistingTask(a.taskId);navigate('tareas')}else if(a.raidId){navigate('raid')}else if(a.projectId){openProject(a.projectId)}else{navigate(canSeeModule(authenticatedUser?.role,'equipo')?'equipo':'automatizacion')}};
  const createAutomationFollowUp=(item:RaidItem)=>{if(!authenticatedUser||authenticatedUser.role==='ingeniero')return;update(current=>{if(!current.projects.some(p=>p.id===item.projectId&&p.status!=='Completado')||!automationAlerts(current,automation.governance,automation.today).some(a=>a.id===item.automationKey&&a.fingerprint===item.automationFingerprint)||current.raids.some(r=>r.automationKey===item.automationKey))return current;return {...current,raids:[item,...current.raids]}})};
  const saveProject = (project: Project, mode: 'Express' | 'Estándar' | 'Transformación', isNew: boolean) => {
    if(isNew){const cat=catalogFor(workspace);const linkError=validateProjectLinks(project,hasMacro(project)?methodsForMacro(cat,project.initiativeId).map(m=>m.id):null,cat.methodologies.map(m=>m.id));if(linkError){flash(linkError);return;}}
    return update((current) => {
      const next = { ...current, projects: isNew ? [project, ...current.projects] : current.projects.map((item) => item.id === project.id ? project : item) };
      if (isNew && project.isProgram) { next.stages=[...next.stages,programStage(project)]; }
      else if (isNew) { const base=createStages(project.id, project.startDate, project.dueDate, current.members, mode,project.planType||'Optimización'); const catalog=catalogFor(current); const plan=(hasMacro(project)||hasMethodology(project))?incorporateProjectPlan(project,base,catalog,proposeProjectPlan(project,base,catalog).map(p=>p.key)):base; next.stages=[...next.stages,...plan]; }
      else{const before=current.projects.find(item=>item.id===project.id);const linkChanged=!!before&&(Number(before.initiativeId)!==Number(project.initiativeId)||before.methodologyId!==project.methodologyId);const mine=current.stages.filter(s=>s.projectId===project.id);const sixStages=mine.length===6&&[1,2,3,4,5,6].every(n=>mine.filter(s=>s.order===n).length===1);if(linkChanged&&sixStages&&(hasMacro(project)||hasMethodology(project))){const catalog=catalogFor(current);next.stages=incorporateProjectPlan(project,current.stages,catalog,proposeProjectPlan(project,current.stages,catalog).map(p=>p.key));}}
      return next;
    });
  };
  const applyIntegratedPlan=(projectId:string,keys:string[])=>{if(!authenticatedUser||!['admin','direccion','gerencia'].includes(authenticatedUser.role)){flash('Permiso insuficiente para generar el plan');return;}update(current=>{const p=current.projects.find(x=>x.id===projectId);if(!p||(!hasMacro(p)&&!hasMethodology(p)))return current;const allowedIds=(hasMacro(p)?methodsForMacro(catalogFor(current),p.initiativeId):catalogFor(current).methodologies).map(m=>m.id);if(hasMethodology(p)&&!allowedIds.includes(p.methodologyId))return current;if(hasMacro(p)&&!hasMethodology(p))return current;const stages=current.stages.filter(x=>x.projectId===projectId);if(stages.length!==6||![1,2,3,4,5,6].every(n=>stages.filter(s=>s.order===n).length===1))return current;return {...current,stages:incorporateProjectPlan(p,current.stages,catalogFor(current),keys)}});flash('Plan actualizado. Verifica la sincronización del espacio compartido.');};
  const migrateProject = (projectId:string) => { update(current=>migrateExistingProject(current,projectId));flash('Metodología actualizada conservando tareas, etapas históricas y evidencias.'); };
  const deleteProject = (projectId: string) => {
    update((current) => ({ ...current, projects: current.projects.filter((project) => project.id !== projectId).map((project) => project.parentProjectId === projectId ? { ...project, parentProjectId: '' } : project), stages: current.stages.filter((stage) => stage.projectId !== projectId), tasks: current.tasks.filter((task) => task.projectId !== projectId), raids: current.raids.filter((item) => item.projectId !== projectId) }));
    setSelectedProjectId(null);
  };
  const updateStage = (stage: Stage) => { if(stage.status==='Completada' && stage.activities.some(activity=>activity.status!=='Completada'||!activity.deliverable.trim()||!activity.evidenceUrl?.startsWith('https://'))){flash('Para cerrar una etapa, completa las actividades y registra entregables con enlaces HTTPS de evidencia.');return;} update((current) => ({ ...current, stages: current.stages.map((item) => item.id === stage.id ? stage : item) })); };
  const addActivity = (stage: Stage, activity: Stage['activities'][number]) => update((current) => ({ ...current, stages: current.stages.map((item) => item.id === stage.id ? { ...item, activities: [...item.activities, activity] } : item) }));
  const updateActivity = (stage: Stage, activity: Stage['activities'][number]) => update((current) => ({ ...current, stages: current.stages.map((item) => item.id === stage.id ? deriveStageFromActivities({ ...item, activities: item.activities.map((old) => old.id === activity.id ? activity : old) }) : item) }));

  const saveTask = (task: Task, isNew: boolean) => { if(task.status==='Completado' && (task.blockedByTaskIds||[]).some(id=>workspace.tasks.some(t=>t.id===id&&t.status!=='Completado'))){flash('No se puede completar: existen tareas predecesoras pendientes.');return;}update((current) => ({ ...current, tasks: isNew ? [task, ...current.tasks] : current.tasks.map((item) => item.id === task.id ? task : item) })); };
  const deleteTask = (id: string) => update((current) => ({ ...current, tasks: current.tasks.filter((task) => task.id !== id), timeLogs: current.timeLogs.filter((log) => log.taskId !== id) }));
  const toggleSubtask = (taskId: string, subtaskId: string) => update((current) => ({ ...current, tasks: current.tasks.map((task) => task.id !== taskId ? task : { ...task, subtasks: task.subtasks.map((subtask) => subtask.id === subtaskId ? { ...subtask, done: !subtask.done } : subtask) }) }));

  const stopTimer = (current: Workspace, task: Task, endAt: Date): Workspace => {
    if (!task.timerStartedAt) return current;
    const start = new Date(task.timerStartedAt);
    const seconds = Math.max(1, Math.floor((endAt.getTime() - start.getTime()) / 1000));
    const hours = seconds / 3600;
    const memberId = task.assigneeId || current.projects.find((project) => project.id === task.projectId)?.ownerId || '';
    return {
      ...current,
      tasks: current.tasks.map((item) => item.id === task.id ? { ...item, actualHours: Number((item.actualHours + hours).toFixed(2)), timerStartedAt: undefined } : item),
      timeLogs: [...current.timeLogs, { id: `time-${crypto.randomUUID()}`, taskId: task.id, memberId, startedAt: start.toISOString(), endedAt: endAt.toISOString(), seconds, source: 'Temporizador', note: '' }],
    };
  };
  const timerAction = (task: Task) => {
    const at = new Date();
    update((current) => {
      const target = current.tasks.find((item) => item.id === task.id);
      if (target?.timerStartedAt) return stopTimer(current, target, at);
      let next = current;
      current.tasks.filter((item) => item.timerStartedAt && item.id !== task.id).forEach((running) => { next = stopTimer(next, running, at); });
      return { ...next, tasks: next.tasks.map((item) => item.id === task.id ? { ...item, timerStartedAt: at.toISOString() } : item) };
    });
    setClockOwner(task.title);
    flash(task.timerStartedAt ? 'Temporizador detenido y horas guardadas' : 'Temporizador iniciado');
  };

  const registerActivityBlocker=(projectId:string,stageId:string,activityId:string,description:string)=>{
    const detail=description.trim();if(detail.length<10){flash('Describe el bloqueo con al menos 10 caracteres.');return;}
    update(current=>{
      const project=current.projects.find(p=>p.id===projectId);
      const stage=current.stages.find(st=>st.id===stageId);
      const activity=stage?.activities.find(a=>a.id===activityId);
      if(!project||!stage||!activity)return current;
      const relatedTaskId='activity-blocker:'+activityId;
      const existing=current.raids.find(x=>x.projectId===projectId&&x.relatedTaskId===relatedTaskId&&x.status!=='Cerrado');
      const raid: RaidItem={id:existing?.id??'raid-'+crypto.randomUUID(),projectId,type:'Incidencia',severity:'Alta',description:'Bloqueo de actividad «'+activity.name+'»: '+detail,ownerId:activity.ownerId||project.ownerId,dueDate:activity.dueDate||project.dueDate,status:'Abierto',response:'Pendiente de plan de desbloqueo',createdAt:existing?.createdAt??new Date().toISOString(),relatedStageId:stageId,relatedTaskId};
      const nextStage=deriveStageFromActivities({...stage,activities:stage.activities.map(a=>a.id===activityId?{...a,status:'Bloqueada' as const,progress:0}:a)});
      return {...current,projects:current.projects.map(p=>p.id===projectId?{...p,semaforo:'Rojo' as const}:p),stages:current.stages.map(st=>st.id===stageId?nextStage:st),raids:existing?current.raids.map(x=>x.id===existing.id?raid:x):[raid,...current.raids]};
    });
    flash('Bloqueo registrado en Riesgos y decisiones');
  };
  const saveRaid = (item: RaidItem, isNew: boolean) => update((current) => ({ ...current, raids: isNew ? [item, ...current.raids] : current.raids.map((old) => old.id === item.id ? item : old) }));
  const saveIndicators=(indicators:PerformanceIndicator[])=>update(current=>({...current,indicators}));
  const saveMember = (member: TeamMember) => update((current) => ({ ...current, members: current.members.some((item) => item.id === member.id) ? current.members.map((item) => item.id === member.id ? member : item) : [...current.members, member] }));
  const saveGraphSettings = (settings: GraphSettings) => update((current) => ({ ...current, graphSettings: settings }));
  const saveGraphAccount = (name: string, accountId: string) => update((current) => ({ ...current, graphConnectedName: name, graphAccountId: accountId }));

  const importFile = async (file: File, mode: 'merge' | 'replace') => {
    if (mode === 'replace' && !window.confirm('Reemplazar eliminará los datos actuales que no estén en el archivo. ¿Descargaste un respaldo y quieres continuar?')) throw new Error('Importación cancelada; no se modificaron los datos.');
    const text = await file.text();
    let next: Workspace; let message: string;
    if (file.name.toLowerCase().endsWith('.csv')) {
      const base = mode === 'replace' ? createEmptyWorkspace() : workspace;
      const result = importCsv(text, base);
      next = result.workspace; message = result.message;
    } else {
      let parsed: unknown;
      try { parsed = JSON.parse(text); } catch { throw new Error('El archivo no es un JSON válido.'); }
      const result = importJson(parsed, workspace, mode);
      next = result.workspace; message = result.message;
    }
    replace(next);
    return message;
  };

  if (loading) return <div className="po-auth"><div className="po-auth-card">Cargando proyectos compartidos…</div></div>;
  const header = PAGE_TITLES[page] || PAGE_TITLES.dashboard;
  const navCount = (key: string) => key === 'tasks' ? workspace.tasks.filter((task) => task.status !== 'Completado').length : workspace.raids.filter((item) => item.status !== 'Cerrado').length;

  return <div className={`app-shell ${navCollapsed?"po-collapsed":""}`}><a className="po-skip-link" href="#processone-content">Saltar al contenido</a>{authenticatedUser&&<ContextHelp page={page} onNavigate={navigate}/>} {authenticatedUser&&<FirstRunWelcome user={authenticatedUser} onNavigate={navigate}/>}<ResponsiveSidebar currentTitle={header.title}><div className="brand"><button type="button" className="po-collapse-btn" aria-label={navCollapsed?"Expandir menú lateral":"Contraer menú lateral"} aria-pressed={navCollapsed} title={navCollapsed?"Expandir menú":"Contraer menú (solo iconos)"} onClick={toggleNav}>{navCollapsed?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}</button><span className="brand-symbol"><span/><span/><span/><span/></span><span className="brand-copy"><b>Process<em>One</em></b><small>IDEAS · PROCESOS · RESULTADOS</small></span></div><div className="workspace-switcher"><span className="workspace-avatar">IT</span><span><small>ESPACIO DE TRABAJO</small><b>{workspace.workspaceName}</b></span><ChevronDown size={14}/></div><SidebarNav items={NAV.filter(item=>canSeeModule(authenticatedUser?.role,item.id)) as unknown as NavItem[]} page={page} onNavigate={navigate} count={navCount as (k?:string)=>number} collapsed={navCollapsed}/><div className="sidebar-spacer"/><div className="sidebar-footer"><div className="local-status"><span/><span><b>Espacio compartido</b><small>{saveStatus==='saved'?'Confirmado por MySQL':saveStatus==='saving'?'Guardando…':'Pendiente de confirmar'}</small></span></div><button onClick={() => navigate('integraciones')}><ArrowLeftRight size={14}/> Conectar Microsoft 365</button><div className="sidebar-version">PROCESSONE <span>·</span> v1.1</div></div></ResponsiveSidebar>
    <main className={`main-area ${drawerRef?"has-drawer":""}`} id="processone-content" tabIndex={-1}><header className="topbar"><div className="topbar-context"><div className="mobile-mark"><span className="brand-symbol"><span/><span/><span/><span/></span></div><div><span className="eyebrow">{header.eyebrow}</span><h1>{header.title}</h1></div></div><div className="topbar-actions">{sessionControls}<button type="button" className="po-topbar-help" aria-label="¿Qué se hace en esta pantalla?" title="¿Qué se hace en esta pantalla?" onClick={() => window.dispatchEvent(new CustomEvent('po-help', { detail: { page } }))}><CircleHelp size={18} aria-hidden="true"/><span>Ayuda</span></button><GlobalSearch workspace={workspace} onProject={openProject} onNavigate={navigate}/><NotificationBell center={automation} onNavigate={navigate} onOpenAlert={openAutomationAlert}/><div className="last-sync"><span/><span><b>MySQL compartido</b><small>{new Date().toLocaleDateString('es-MX',{day:'numeric',month:'short'})}</small></span></div><button className="top-add-button" onClick={() => { setPendingNewProject(true); navigate('proyectos'); }}><Plus size={15}/> Nuevo proyecto</button><label title="Selecciona tu perfil local (no es inicio de sesión)" className="po-profile-selector"><span>Perfil local</span><select aria-label="Perfil local" value={viewerId} onChange={(event) => { setViewerId(event.target.value); localStorage.setItem('itm-local-viewer-v1',event.target.value); }} className="po-profile-select"><option value="">Equipo</option>{workspace.members.map((member) => <option key={member.id} value={member.id}>{member.name} · {member.role === 'Dirección' ? 'Perfil' : member.role}</option>)}</select></label><button className="avatar-user" title={authenticatedUser?.name||viewerName||clockOwner} onClick={()=>navigate('perfil')}><AnimalAvatar emoji={authenticatedUser?.avatar_animal} name={authenticatedUser?.name||viewerName||'IT'} size={34}/></button></div></header><div className="main-content"><SharedSaveStatus status={saveStatus} at={lastSavedAt} error={storageError} workspace={workspace} onReload={reload}/><ErrorBanner text={syncWarning}/><WorkItemDrawerProvider value={{open:setDrawerRef,close:closeDrawer,current:drawerRef}}><SharedControlsContext.Provider value={{update,canEdit:!!authenticatedUser&&authenticatedUser.role!=='ingeniero',canAuthorize:!!authenticatedUser&&['admin','direccion','gerencia'].includes(authenticatedUser.role),isSaving:saveStatus==='saving',blocked:saveStatus==='error'||saveStatus==='conflict'||loading}}><Suspense fallback={<div className="page-loading"><span/>Cargando módulo…</div>}>{page === 'dashboard' && <Dashboard workspace={workspace} onOpenProject={openProject} onNavigate={navigate} viewerName={viewerName} viewerRole={viewerRole === 'Dirección' ? '' : viewerRole}/>} {page === 'proyectos' && <ProjectsPage onRequestsApproved={reload} onApplyPlan={applyIntegratedPlan} workspace={workspace} selectedProjectId={selectedProjectId} onSelectProject={setSelectedProjectId} onSaveProject={saveProject} onDeleteProject={deleteProject} onMigrateProject={migrateProject} onUpdateStage={updateStage} onAddActivity={addActivity} onUpdateActivity={updateActivity} onSaveTask={saveTask} onOpenRaid={(projectId) => { setPendingRaidProject(projectId); navigate('raid'); }} onRegisterBlocker={registerActivityBlocker} toast={flash} openNewProject={pendingNewProject} clearNewProject={() => setPendingNewProject(false)}/>} {page === 'iniciativas' && <InitiativesPage workspace={workspace} onNewProject={()=>{setPendingNewProject(true);navigate('proyectos')}} onOpenProject={openProject} onSaveCatalog={catalog=>{if(!authenticatedUser||!['admin','direccion','gerencia'].includes(authenticatedUser.role))return;update(current=>({...current,alignmentCatalog:catalog}));}}/>} {page === 'usuarios' && <UsersPage/>} {page === 'auditoria' && <AuditPage/>} {page === 'perfil' && <ProfilePage/>} {page === 'mi-trabajo' && <MyWorkPage workspace={workspace} onOpenProject={openProject} onSaveTask={saveTask} onUpdateActivity={updateActivity} onRegisterBlocker={registerActivityBlocker}/>} {page === 'tareas' && <TasksPage initialTaskId={pendingExistingTask??undefined} workspace={workspace} onSaveTask={saveTask} onDeleteTask={deleteTask} onToggleSubtask={toggleSubtask} onTimer={timerAction} now={now} initialProjectId={pendingTask?.projectId} initialStageId={pendingTask?.stageId} clearInitialSelection={() => {setPendingTask(null);setPendingExistingTask(null)}} toast={flash}/>} {page === 'equipo' && <TeamPage workspace={workspace} onSaveMember={saveMember} toast={flash}/>} {page === 'raid' && <RaidPage workspace={workspace} onSave={saveRaid} onDelete={(id) => update((current) => ({ ...current, raids: current.raids.filter((item) => item.id !== id) }))} toast={flash} initialProjectId={pendingRaidProject} clearInitialProject={() => setPendingRaidProject(undefined)}/>} {page === 'reportes' && <ReportsPage workspace={workspace} onSaveIndicators={saveIndicators} onOpenProject={openProject}/>}  {page === 'gobierno' && <GovernancePage initialItemId={pendingGovernance??undefined} onClearInitial={()=>setPendingGovernance(null)} workspace={workspace} onOpenProject={openProject} onManageUsers={()=>navigate('usuarios')}/>} {page === 'datos' && <DataPage workspace={workspace} onImportFile={importFile} onEmpty={() => replace(createEmptyWorkspace())} onLoadDemo={() => replace(structuredClone(DEMO_WORKSPACE))} toast={flash}/>} {page === 'validacion' && <ValidationPage workspace={workspace} onOpenProject={openProject} sourceError={storageError||syncWarning}/>} {page === 'automatizacion' && <AutomationPage workspace={workspace} user={authenticatedUser} center={automation} onOpenAlert={openAutomationAlert} onCreateFollowUp={createAutomationFollowUp} onSaveSettings={settings=>{if(!authenticatedUser||!['admin','direccion','gerencia'].includes(authenticatedUser.role))return;update(current=>({...current,automationSettings:settings}))}}/>} {page === 'integraciones' && <IntegrationsPage workspace={workspace} onSaveSettings={saveGraphSettings} onConnection={saveGraphAccount} onUpdateTask={(task) => saveTask(task,false)} onUpdateProject={(project) => update((current) => ({ ...current, projects: current.projects.map((item) => item.id === project.id ? project : item) }))} toast={flash}/>}</Suspense></SharedControlsContext.Provider>{drawerRef&&<Suspense fallback={null}><WorkItemDrawer workspace={workspace} target={drawerRef} authorName={authenticatedUser?.name||viewerName||'Equipo'} onClose={closeDrawer} onOpenProject={(id)=>{setDrawerRef(null);openProject(id);}} onSaveTask={saveTask} onUpdateActivity={updateActivity} onRegisterBlocker={registerActivityBlocker}/></Suspense>}</WorkItemDrawerProvider></div><footer className="main-footer"><span>PROCESSONE · IDEAS · PROCESOS · RESULTADOS</span><span><span className="footer-dot"/> Espacio de trabajo compartido</span></footer></main><Toast message={toastMessage} onClose={() => setToastMessage('')}/></div>;
}
