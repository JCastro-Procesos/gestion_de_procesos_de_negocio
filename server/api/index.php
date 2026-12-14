<?php
declare(strict_types=1);
// ProcessOne API: PHP 8.1+, PDO MySQL. Secrets must be defined outside public_html.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
if (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS'] === 'off') { http_response_code(403); echo '{"error":"HTTPS requerido"}'; exit; }
// La configuración se elige por la carpeta física donde está instalada la API (no se puede falsificar desde el navegador).
// Pruebas: .../public_html/procesos-pruebas/api  ·  Producción: cualquier otra ubicación.
$isStaging = str_contains(__DIR__, '/procesos-pruebas/');
$config = $isStaging
  ? '/home/u378754586/processone-pruebas-private/config.php'
  : '/home/u378754586/processone-private/config.php';
if ($isStaging) { header('X-Robots-Tag: noindex, nofollow'); }
if (!is_file($config)) { http_response_code(503); echo '{"error":"Servidor sin configurar"}'; exit; }
ob_start(); $settings = require $config; ob_end_clean();
if (!is_array($settings)) { http_response_code(503); exit; }
try {
 $db = new PDO('mysql:host='.($settings['host']??'localhost').';dbname='.$settings['database'].';charset=utf8mb4', $settings['username'], $settings['password'], [
 PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES=>false
 ]);
} catch (Throwable $e) { http_response_code(503); echo '{"error":"Base de datos no disponible"}'; exit; }
session_name('processone_session');
session_set_cookie_params(['lifetime'=>0,'path'=>'/api','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
ini_set('session.use_strict_mode','1');
session_start();
function reply(int $status,array $data):never { http_response_code($status); echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE); exit; }
function input():array { $raw=file_get_contents('php://input'); if(strlen($raw)>2000000)reply(413,['error'=>'Solicitud demasiado grande']); $x=json_decode($raw,true); if(!is_array($x))reply(400,['error'=>'JSON inválido']); return $x; }
function csrf():void { if(!hash_equals($_SESSION['csrf']??'',$_SERVER['HTTP_X_CSRF_TOKEN']??''))reply(403,['error'=>'Sesión inválida']); }
function member(PDO $db,bool $allowPending=false):array {
 if(empty($_SESSION['uid']))reply(401,['error'=>'Inicia sesión']);
 $q=$db->prepare('SELECT id,name,email,role,active,avatar_animal,must_change_password FROM po_users WHERE id=? LIMIT 1');$q->execute([$_SESSION['uid']]);$u=$q->fetch();
 if(!$u || !$u['active']) { session_destroy(); reply(401,['error'=>'Acceso deshabilitado']); }
 $u['mustChangePassword']=(bool)$u['must_change_password'];unset($u['must_change_password']);
 // Presencia: registra actividad como máximo una vez por minuto.
 try{$db->prepare('UPDATE po_users SET last_seen_at=NOW() WHERE id=? AND (last_seen_at IS NULL OR last_seen_at<DATE_SUB(NOW(),INTERVAL 60 SECOND))')->execute([$u['id']]);}catch(Throwable $e){/* migración de presencia pendiente */}
 if($u['mustChangePassword'] && !$allowPending)reply(403,['error'=>'Debes cambiar tu contraseña temporal antes de continuar','code'=>'must_change_password']);
 return $u;
}
function level(string $role):int { return ['ingeniero'=>1,'especialista'=>2,'gerencia'=>3,'direccion'=>4,'admin'=>5][$role]??0; }
function logAction(PDO $db,int $uid,string $action,string $entity,string $id):void {
 $q=$db->prepare('INSERT INTO po_audit_log(actor_id,action,entity_type,entity_id) VALUES (?,?,?,?)');$q->execute([$uid,$action,$entity,$id]);
}

function authToken(PDO $db,int $userId,string $purpose,int $hours):string {
 $token=bin2hex(random_bytes(32));
 $db->prepare('UPDATE po_auth_tokens SET consumed_at=NOW() WHERE user_id=? AND purpose=? AND consumed_at IS NULL')->execute([$userId,$purpose]);
 $db->prepare('INSERT INTO po_auth_tokens(user_id,purpose,token_hash,expires_at) VALUES (?,?,?,DATE_ADD(NOW(),INTERVAL ? HOUR))')->execute([$userId,$purpose,hash('sha256',$token),$hours]);
 return $token;
}
// ---------- Correo (SMTP Hostinger con respaldo a mail()) ----------
function smtpCmd($fp,?string $cmd,array $ok):string {
 if($cmd!==null)fwrite($fp,$cmd."\r\n");
 $resp='';while(($line=fgets($fp,515))!==false){$resp.=$line;if(strlen($line)<4||$line[3]===' ')break;}
 if(!in_array((int)substr($resp,0,3),$ok,true))throw new RuntimeException('SMTP '.($resp===''?'sin respuesta (credenciales o conexión)':trim(substr($resp,0,120))));
 return $resp;
}
function smtpSend(array $s,string $to,string $subject,string $body):bool {
 $host=(string)($s['smtp_host']??'');$port=(int)($s['smtp_port']??465);$user=(string)($s['smtp_user']??'');$pass=(string)($s['smtp_pass']??'');
 $from=filter_var($s['mail_from']??'',FILTER_VALIDATE_EMAIL)?(string)$s['mail_from']:$user;$fromName=(string)($s['mail_from_name']??'ProcessOne');
 $fp=@stream_socket_client(($port===465?'ssl://':'tcp://').$host.':'.$port,$errno,$errstr,15,STREAM_CLIENT_CONNECT,stream_context_create(['ssl'=>['verify_peer'=>true,'verify_peer_name'=>true]]));
 if(!$fp)throw new RuntimeException('Conexión SMTP: '.$errstr);
 stream_set_timeout($fp,15);
 try{
  smtpCmd($fp,null,[220]);$ehlo='EHLO '.(parse_url((string)($s['public_url']??''),PHP_URL_HOST)?:'localhost');smtpCmd($fp,$ehlo,[250]);
  if($port!==465){smtpCmd($fp,'STARTTLS',[220]);if(!stream_socket_enable_crypto($fp,true,STREAM_CRYPTO_METHOD_TLS_CLIENT))throw new RuntimeException('STARTTLS falló');smtpCmd($fp,$ehlo,[250]);}
  smtpCmd($fp,'AUTH LOGIN',[334]);smtpCmd($fp,base64_encode($user),[334]);smtpCmd($fp,base64_encode($pass),[235]);
  smtpCmd($fp,'MAIL FROM:<'.$from.'>',[250]);smtpCmd($fp,'RCPT TO:<'.$to.'>',[250,251]);smtpCmd($fp,'DATA',[354]);
  $headers=['Date: '.date('r'),'From: =?UTF-8?B?'.base64_encode($fromName).'?= <'.$from.'>','To: <'.$to.'>','Subject: =?UTF-8?B?'.base64_encode($subject).'?=',
   'Message-ID: <'.bin2hex(random_bytes(12)).'@'.(explode('@',$from)[1]??'localhost').'>','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64'];
  smtpCmd($fp,implode("\r\n",$headers)."\r\n\r\n".chunk_split(base64_encode($body))."\r\n.",[250]);
  smtpCmd($fp,'QUIT',[221]);return true;
 }finally{fclose($fp);}
}
function sendMail(array $s,string $to,string $subject,string $body):bool {
 try{
  if(!empty($s['smtp_host'])&&!empty($s['smtp_user'])&&!empty($s['smtp_pass']))return smtpSend($s,$to,$subject,$body);
  $from=$s['mail_from']??'';if(!filter_var($from,FILTER_VALIDATE_EMAIL)){error_log('ProcessOne correo: falta smtp_* o mail_from en config.php');return false;}
  return mail($to,'=?UTF-8?B?'.base64_encode($subject).'?=',$body,'From: '.$from."\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8");
 }catch(Throwable $e){error_log('ProcessOne correo: '.$e->getMessage());return false;}
}
function baseUrl(array $s):string { return rtrim((string)($s['public_url']??'https://procesos.viajescasal.com'),'/'); }
function authLink(array $settings,string $token,string $purpose):string { return baseUrl($settings).'/?auth='.$purpose.'&token='.rawurlencode($token); }
function tempPassword():string { $a='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';$p='';for($i=0;$i<14;$i++)$p.=$a[random_int(0,strlen($a)-1)];return substr($p,0,7).'-'.substr($p,7); }
const TEMP_HOURS=48;
function inviteReply(array $r,string $email,string $okMsg):array {
 // Si el correo falla, se muestra la contraseña temporal SOLO al administrador para que la comparta por un canal seguro.
 return $r['sent']?['ok'=>true,'sent'=>true,'message'=>$okMsg]:['ok'=>true,'sent'=>false,'tempPassword'=>$r['temp'],'message'=>'No se pudo enviar el correo a '.$email.'. Comparte la contraseña temporal por un canal seguro (vence en '.TEMP_HOURS.' h) y revisa la configuración SMTP.'];
}
// Asigna contraseña temporal (vence en 48 h, obliga a cambiarla) y envía la invitación.
function issueInvite(PDO $db,array $settings,int $id,string $name,string $email):array {
 $temp=tempPassword();
 $db->prepare('UPDATE po_users SET password_hash=?,invitation_pending=1,must_change_password=1,temp_password_expires_at=DATE_ADD(NOW(),INTERVAL ? HOUR) WHERE id=?')->execute([password_hash($temp,PASSWORD_DEFAULT),TEMP_HOURS,$id]);
 $url=baseUrl($settings).'/?acceso='.rawurlencode($email);
 $body="Hola $name,\n\nTe dieron acceso a ProcessOne.\n\n1. Entra aquí: $url\n2. Correo: $email\n3. Contraseña temporal: $temp\n\nLa contraseña temporal vence en ".TEMP_HOURS." horas. Al entrar, el sistema te pedirá crear tu propia contraseña (mínimo 12 caracteres).\n\nSi no esperabas este correo, ignóralo.\n\nProcessOne";
 return ['sent'=>sendMail($settings,$email,'Tu acceso a ProcessOne',$body),'temp'=>$temp];
}
$action=$_GET['action']??'';
$method=$_SERVER['REQUEST_METHOD']??'GET';

if($action==='token_validate' && $method==='POST'){
 $d=input();$token=(string)($d['token']??'');$purpose=(string)($d['purpose']??'');
 if(!preg_match('/^[a-f0-9]{64}$/',$token)||!in_array($purpose,['invite','reset'],true))reply(400,['error'=>'Enlace inválido']);
 $q=$db->prepare('SELECT t.id FROM po_auth_tokens t JOIN po_users u ON u.id=t.user_id WHERE t.token_hash=? AND t.purpose=? AND t.consumed_at IS NULL AND t.expires_at>NOW() AND u.active=1 LIMIT 1');
 $q->execute([hash('sha256',$token),$purpose]);reply(200,['valid'=>(bool)$q->fetch()]);
}
if($action==='token_consume' && $method==='POST'){
 $d=input();$token=(string)($d['token']??'');$purpose=(string)($d['purpose']??'');$password=(string)($d['password']??'');
 if(!preg_match('/^[a-f0-9]{64}$/',$token)||!in_array($purpose,['invite','reset'],true)||strlen($password)<12||strlen($password)>256)reply(400,['error'=>'Enlace o contraseña inválidos (mínimo 12 caracteres)']);
 $db->beginTransaction();
 try{
  $q=$db->prepare('SELECT t.id,t.user_id FROM po_auth_tokens t JOIN po_users u ON u.id=t.user_id WHERE t.token_hash=? AND t.purpose=? AND t.consumed_at IS NULL AND t.expires_at>NOW() AND u.active=1 LIMIT 1 FOR UPDATE');
  $q->execute([hash('sha256',$token),$purpose]);$row=$q->fetch();
  if(!$row){$db->rollBack();reply(400,['error'=>'El enlace expiró o ya fue utilizado']);}
  $db->prepare('UPDATE po_users SET password_hash=?,invitation_pending=0,must_change_password=0,temp_password_expires_at=NULL WHERE id=?')->execute([password_hash($password,PASSWORD_DEFAULT),$row['user_id']]);
  $db->prepare('UPDATE po_auth_tokens SET consumed_at=NOW() WHERE user_id=? AND consumed_at IS NULL')->execute([$row['user_id']]);
  logAction($db,(int)$row['user_id'],'set_password','user',(string)$row['user_id']);$db->commit();reply(200,['ok'=>true]);
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();reply(500,['error'=>'No fue posible actualizar la contraseña']);}
}
if($action==='password_forgot' && $method==='POST'){
 $d=input();$email=strtolower(trim((string)($d['email']??'')));
 // Respuesta uniforme para evitar enumeración de usuarios.
 if(filter_var($email,FILTER_VALIDATE_EMAIL)){
  $q=$db->prepare('SELECT id FROM po_users WHERE email=? AND active=1 AND invitation_pending=0');$q->execute([$email]);$id=$q->fetchColumn();
  if($id){
   $recent=$db->prepare("SELECT COUNT(*) FROM po_auth_tokens WHERE user_id=? AND purpose='reset' AND created_at>DATE_SUB(NOW(),INTERVAL 15 MINUTE)");$recent->execute([$id]);
   if((int)$recent->fetchColumn()<1){$token=authToken($db,(int)$id,'reset',1);
    sendMail($settings,$email,'Restablecer contraseña ProcessOne',"Recibimos una solicitud para restablecer tu contraseña de ProcessOne.\n\nAbre este enlace (válido 1 hora) y crea una nueva contraseña:\n".authLink($settings,$token,'reset')."\n\nSi no lo solicitaste, ignora este mensaje; tu contraseña actual sigue funcionando.\n\nProcessOne");}
  }
 }
 reply(200,['ok'=>true,'message'=>'Si existe una cuenta activa, recibirás instrucciones por correo.']);
}
if($action==='login' && $method==='POST'){
 $d=input();$email=strtolower(trim((string)($d['email']??'')));$password=(string)($d['password']??'');
 $limit=$db->prepare('SELECT COUNT(*) FROM po_login_attempts WHERE ip_hash=? AND attempted_at > DATE_SUB(NOW(), INTERVAL 15 MINUTE)');$ipHash=hash('sha256',($_SERVER['REMOTE_ADDR']??'unknown').($settings['rate_secret']??''));$limit->execute([$ipHash]);if((int)$limit->fetchColumn()>=10)reply(429,['error'=>'Demasiados intentos. Intenta más tarde.']);
 $q=$db->prepare('SELECT id,name,email,password_hash,role,active,invitation_pending,must_change_password,(temp_password_expires_at IS NOT NULL AND temp_password_expires_at<NOW()) temp_expired FROM po_users WHERE email=? LIMIT 1');$q->execute([$email]);$u=$q->fetch();
 $pendingOk=$u && (!empty($u['must_change_password']) && empty($u['temp_expired']));
 if($u && $u['active'] && !empty($u['must_change_password']) && !empty($u['temp_expired']) && password_verify($password,$u['password_hash']))reply(401,['error'=>'Tu contraseña temporal venció. Pide al administrador que reenvíe la invitación.']);
 if(!$u || !$u['active'] || (!empty($u['invitation_pending']) && !$pendingOk) || !password_verify($password,$u['password_hash'])){$fail=$db->prepare('INSERT INTO po_login_attempts(ip_hash) VALUES (?)');$fail->execute([$ipHash]);usleep(300000);reply(401,['error'=>'Credenciales inválidas']);}
 session_regenerate_id(true);$_SESSION['uid']=(int)$u['id'];$_SESSION['csrf']=bin2hex(random_bytes(32));$u['mustChangePassword']=(bool)$u['must_change_password'];unset($u['password_hash'],$u['invitation_pending'],$u['must_change_password'],$u['temp_expired']);
 try{$db->prepare('UPDATE po_users SET last_login_at=NOW(),last_seen_at=NOW() WHERE id=?')->execute([$u['id']]);}catch(Throwable $e){}
 logAction($db,(int)$u['id'],'login','user',(string)$u['id']);reply(200,['user'=>$u,'csrf'=>$_SESSION['csrf']]);
}
if($action==='session' && $method==='GET'){
 $u=member($db,true);$_SESSION['csrf']??=bin2hex(random_bytes(32));reply(200,['user'=>$u,'csrf'=>$_SESSION['csrf']]);
}
if($action==='logout' && $method==='POST'){csrf();if(!empty($_SESSION['uid'])){try{$db->prepare('UPDATE po_users SET last_logout_at=NOW() WHERE id=?')->execute([$_SESSION['uid']]);}catch(Throwable $e){}}session_destroy();reply(200,['ok'=>true]);}
if($action==='password_change' && $method==='POST'){
 csrf();$me=member($db,true);$d=input();$old=(string)($d['oldPassword']??'');$new=(string)($d['newPassword']??'');
 if(strlen($new)<12||strlen($new)>256)reply(400,['error'=>'La contraseña debe tener al menos 12 caracteres']);
 if(hash_equals($old,$new))reply(400,['error'=>'La nueva contraseña debe ser distinta a la actual']);
 $q=$db->prepare('SELECT password_hash FROM po_users WHERE id=?');$q->execute([$me['id']]);
 if(!password_verify($old,(string)$q->fetchColumn()))reply(403,['error'=>'Contraseña actual incorrecta']);
 $db->prepare('UPDATE po_users SET password_hash=?,invitation_pending=0,must_change_password=0,temp_password_expires_at=NULL WHERE id=?')->execute([password_hash($new,PASSWORD_DEFAULT),$me['id']]);
 $db->prepare('UPDATE po_auth_tokens SET consumed_at=NOW() WHERE user_id=? AND consumed_at IS NULL')->execute([$me['id']]);
 session_regenerate_id(true);
 logAction($db,(int)$me['id'],'change_password','user',(string)$me['id']);reply(200,['ok'=>true,'user'=>member($db)]);
}
$u=member($db);$uid=(int)$u['id'];$role=$u['role'];
if($action==='project_controls_history')require __DIR__.'/project_controls_history.php';
if($action==='project_requests')require __DIR__.'/project_requests.php';
if($action==='cells_v12') require __DIR__.'/cells_v12.php';
if($action==='initiative_details_v12') require __DIR__.'/initiative_details_v12.php';
if(in_array($action,['methodologies_v12','initiative_kpis_v12'],true)) require __DIR__.'/strategy_v12.php';
if($action==='project_strategy_v12') require __DIR__.'/project_strategy_v12.php';
if($action==='profile' && $method==='PUT'){
 csrf();$d=input();$name=trim((string)($d['name']??''));$avatar=(string)($d['avatar_animal']??'');
 $allowed=['🦊','🐯','🦁','🐼','🐻','🦉','🐬','🦋','🐢','🦄','🐺','🦜',''];
 if(mb_strlen($name)<2||mb_strlen($name)>120||!in_array($avatar,$allowed,true))reply(400,['error'=>'Nombre o avatar inválido']);
 $db->prepare('UPDATE po_users SET name=?,avatar_animal=? WHERE id=?')->execute([$name,$avatar,$uid]);
 logAction($db,$uid,'update_profile','user',(string)$uid);
 reply(200,['ok'=>true,'user'=>member($db)]);
}
if($action==='workspace' && $method==='GET'){
 $q=$db->query("SELECT payload,revision FROM po_workspace WHERE id='main' LIMIT 1");$w=$q->fetch();
 $payload=$w?json_decode($w['payload'],true):null;
 if(is_array($payload)){
 $people=$db->query('SELECT id,name,email,role,active FROM po_users WHERE active=1')->fetchAll();
 $existing=[];foreach(($payload['members']??[]) as $m){$existing[(string)($m['id']??'')]=$m;}
 foreach($people as $person){$key='user-'.$person['id'];$old=$existing[$key]??[];$existing[$key]=array_merge(['id'=>$key,'name'=>$person['name'],'role'=>$person['role'],'email'=>$person['email'],'capacityHours'=>36,'color'=>'#5367d8'],$old,['name'=>$person['name'],'email'=>$person['email']]);}
 // Quien fue eliminado o desactivado ya no aparece en Equipo y capacidad.
 $activeKeys=[];foreach($people as $person)$activeKeys['user-'.$person['id']]=true;
 foreach(array_keys($existing) as $k){if(preg_match('/^user-\d+$/',(string)$k)&&!isset($activeKeys[$k]))unset($existing[$k]);}
 $payload['members']=array_values($existing);
 }
 if($role!=='admin' && is_array($payload) && isset($payload['members'])){foreach($payload['members'] as &$m){if(in_array(strtolower((string)($m['role']??'')),['dirección','direccion'],true))$m['role']='';}unset($m);}
 reply(200,['workspace'=>$payload,'revision'=>$w?(int)$w['revision']:0]);
}
if($action==='workspace' && $method==='PUT'){
 require_once __DIR__.'/automation_policy.php';
 require_once __DIR__.'/project_controls_policy.php';
 csrf();if(level($role)<2)reply(403,['error'=>'Permiso insuficiente para modificar el espacio compartido']);$d=input();$payload=$d['workspace']??null;$rev=$d['revision']??null;
 if(!is_array($payload)||!is_int($rev)||!isset($payload['projects'],$payload['tasks'],$payload['members'])||!is_array($payload['projects'])||!is_array($payload['tasks']))reply(400,['error'=>'Datos inválidos']);
 if(level($role)<3){
  // Especialista e Ingeniero: no pueden cambiar la metodología de proyectos existentes.
  $prev=$db->query("SELECT payload FROM po_workspace WHERE id='main' LIMIT 1")->fetchColumn();$prev=$prev?json_decode((string)$prev,true):null;$was=[];
  foreach(($prev['projects']??[]) as $p){if(is_array($p)&&isset($p['id']))$was[(string)$p['id']]=$p['methodologyId']??null;}
  foreach($payload['projects'] as $p){if(is_array($p)&&isset($p['id'])&&array_key_exists((string)$p['id'],$was)&&($p['methodologyId']??null)!=$was[(string)$p['id']])reply(403,['error'=>'Solo Gerencia, Dirección o Administración pueden cambiar la metodología de un proyecto']);}
 }
 if(level($role)<3){
  $prevJson=$db->query("SELECT payload FROM po_workspace WHERE id='main' LIMIT 1")->fetchColumn();
  $previous=$prevJson?json_decode((string)$prevJson,true):[];
  $priorProjects=[];foreach(($previous['projects']??[]) as $p){if(is_array($p)&&isset($p['id']))$priorProjects[(string)$p['id']]=$p['initiativeId']??null;}
  foreach($payload['projects'] as $p){if(!is_array($p)||empty($p['id']))continue;$id=(string)$p['id'];if(array_key_exists('initiativeId',$p)&&($p['initiativeId']??null)!=($priorProjects[$id]??null))reply(403,['error'=>'Solo Gerencia, Dirección o Administración pueden cambiar la iniciativa estratégica']);}
 }
 // El catálogo se guarda con el workspace y su revisión; no requiere nuevas tablas.
 if(array_key_exists('alignmentCatalog',$payload)){
  $catalog=$payload['alignmentCatalog'];
  if(!is_array($catalog)||($catalog['version']??null)!==1||!is_array($catalog['methodologies']??null)||count($catalog['methodologies'])!==5||!is_array($catalog['macroActivities']??null)||count($catalog['macroActivities'])>500)reply(400,['error'=>'Catálogo de alineación inválido']);
  $validActivities=function($rows):bool{
   if(!is_array($rows)||count($rows)>100)return false;$seen=[];
   foreach($rows as $a){if(!is_array($a)||!is_string($a['id']??null)||$a['id']===''||strlen($a['id'])>100||isset($seen[$a['id']]))return false;$seen[$a['id']]=true;
    foreach(['title'=>190,'deliverable'=>500,'acceptanceCriteria'=>2000] as $k=>$max)if(!is_string($a[$k]??null)||trim($a[$k])===''||mb_strlen($a[$k])>$max)return false;
    if(!is_int($a['stageOrder']??null)||$a['stageOrder']<1||$a['stageOrder']>6||!is_numeric($a['estimatedDays']??null)||!is_finite((float)$a['estimatedDays'])||$a['estimatedDays']<0||$a['estimatedDays']>3650||!is_string($a['suggestedRole']??null)||mb_strlen($a['suggestedRole'])>100)return false;
   }return true;
  };
  $ids=[];foreach($catalog['methodologies'] as $m){
   if(!is_array($m)||!is_int($m['id']??null)||$m['id']<1||$m['id']>5||isset($ids[$m['id']])||!is_int($m['version']??null)||$m['version']<1)reply(400,['error'=>'Metodología de catálogo inválida']);$ids[$m['id']]=true;
   foreach(['name'=>190,'description'=>2000] as $k=>$max)if(!is_string($m[$k]??null)||trim($m[$k])===''||mb_strlen($m[$k])>$max)reply(400,['error'=>'Completa nombre y propósito de metodología']);
   if(!is_array($m['outputs']??null)||!count($m['outputs'])||count($m['outputs'])>100||!$validActivities($m['activities']??null)||!is_array($m['kpis']??null)||count($m['kpis'])>50)reply(400,['error'=>'Actividades o entregables inválidos']);
   foreach($m['outputs'] as $output)if(!is_string($output)||trim($output)===''||mb_strlen($output)>500)reply(400,['error'=>'Entregable inválido']);
   $kpiIds=[];foreach($m['kpis'] as $k){
    if(!is_array($k)||!is_string($k['id']??null)||$k['id']===''||strlen($k['id'])>100||isset($kpiIds[$k['id']])||!in_array($k['direction']??'', ['increase','decrease'],true))reply(400,['error'=>'KPI de metodología inválido']);$kpiIds[$k['id']]=true;
    foreach(['name'=>190,'unit'=>60,'frequency'=>60,'formula'=>1000,'source'=>500] as $key=>$max)if(!is_string($k[$key]??null)||mb_strlen($k[$key])>$max||(in_array($key,['name','unit','frequency'],true)&&trim($k[$key])===''))reply(400,['error'=>'Definición de KPI inválida']);
    foreach(['baseline','target'] as $key)if(($k[$key]??null)!==null&&(!is_numeric($k[$key])||!is_finite((float)$k[$key])))reply(400,['error'=>'Línea base o meta inválida']);
    if(($k['baseline']??null)!==null&&($k['target']??null)!==null&&($k['direction']==='increase'?$k['target']<=$k['baseline']:$k['target']>=$k['baseline']))reply(400,['error'=>'La meta debe seguir la dirección del KPI']);
   }
  }
  foreach($catalog['macroActivities'] as $id=>$rows)if(!ctype_digit((string)$id)||(int)$id<1||!$validActivities($rows))reply(400,['error'=>'Plan de macroiniciativa inválido']);
  if(isset($catalog['macroMethodologyIds'])){
   if(!is_array($catalog['macroMethodologyIds'])||count($catalog['macroMethodologyIds'])>500)reply(400,['error'=>'Vinculación macroiniciativa-metodología inválida']);
   foreach($catalog['macroMethodologyIds'] as $id=>$methodIds){
    if(!ctype_digit((string)$id)||(int)$id<1||!is_array($methodIds)||count($methodIds)<1||count($methodIds)>5)reply(400,['error'=>'Selecciona al menos una metodología válida por macroiniciativa']);
    foreach($methodIds as $mid)if(!is_int($mid)||$mid<1||$mid>5)reply(400,['error'=>'Metodología vinculada inválida']);
    if(count(array_unique($methodIds))!==count($methodIds))reply(400,['error'=>'No repitas metodologías en una macroiniciativa']);
   }
  }
 }
 $json=json_encode($payload,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
 if(strlen($json)>1500000)reply(413,['error'=>'Espacio demasiado grande']);
 $db->beginTransaction();
 try {
 $q=$db->query("SELECT revision FROM po_workspace WHERE id='main' FOR UPDATE");$old=$q->fetch();$current=$old?(int)$old['revision']:0;
 if($rev!==$current){$db->rollBack();reply(409,['error'=>'Los datos cambiaron en otra sesión. Recarga antes de guardar.']);}
 $priorPayload=$db->query("SELECT payload FROM po_workspace WHERE id='main'")->fetchColumn();$priorPayload=$priorPayload?json_decode((string)$priorPayload,true):[];
 // Un cliente antiguo que no conoce el catálogo no puede borrarlo al guardar otro cambio.
 if(!array_key_exists('alignmentCatalog',$payload)&&isset($priorPayload['alignmentCatalog']))$payload['alignmentCatalog']=$priorPayload['alignmentCatalog'];
 try{$payload=automationSettingsWrite($payload,$priorPayload,level($role));$payload=controlsWrite($payload,$priorPayload,level($role));}catch(InvalidArgumentException $e){$db->rollBack();reply(400,['error'=>$e->getMessage()]);}catch(DomainException $e){$db->rollBack();reply(403,['error'=>$e->getMessage()]);}
 $controlsChanged=json_encode($payload['projectControls']??null)!==json_encode($priorPayload['projectControls']??null);
 $automationChanged=json_encode($payload['automationSettings']??null)!==json_encode($priorPayload['automationSettings']??null);
 $catalogChanged=json_encode($payload['alignmentCatalog']??null)!==json_encode($priorPayload['alignmentCatalog']??null);
 if($catalogChanged&&level($role)<3){$db->rollBack();reply(403,['error'=>'Solo Gerencia, Dirección o Administración pueden editar el catálogo de metodologías y macroiniciativas']);}
 $priorProjectIds=[];foreach(($priorPayload['projects']??[]) as $p)if(is_array($p)&&isset($p['id']))$priorProjectIds[(string)$p['id']]=true;
 foreach($payload['projects'] as $p){
  if(!is_array($p)||empty($p['id'])||isset($priorProjectIds[(string)$p['id']]))continue;
  if(level($role)<3){$db->rollBack();reply(403,['error'=>'Solicita la aprobación de Gerencia, Dirección o Administración para crear un proyecto']);}
  $iid=$p['initiativeId']??null;$mid=$p['methodologyId']??null;
  $hasMacro=is_numeric($iid)&&(int)$iid>=1;
  if(!is_numeric($mid)||(int)$mid<0||(int)$mid>5||($hasMacro&&(int)$mid<1)||trim((string)($p['area']??''))===''){$db->rollBack();reply(400,['error'=>'Los proyectos nuevos requieren área cliente; si pertenecen a una macroiniciativa también requieren metodología (0 = sin metodología solo en proyectos sin macroiniciativa)']);}
  $allowed=$hasMacro?($payload['alignmentCatalog']['macroMethodologyIds'][(string)(int)$iid]??[]):[];
  if($hasMacro&&$allowed&&!in_array((int)$mid,$allowed,true)){$db->rollBack();reply(400,['error'=>'La metodología del proyecto no está vinculada a su macroiniciativa']);}
 }
 $json=json_encode($payload,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);if(strlen($json)>1500000){$db->rollBack();reply(413,['error'=>'Espacio demasiado grande']);}
 $sync=$db->prepare('INSERT INTO po_projects(id,name,description,status,payload) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name),description=VALUES(description),status=VALUES(status),payload=VALUES(payload)');
 foreach($payload['projects'] as $p){if(!is_array($p)||empty($p['id'])||empty($p['name']))continue;$sync->execute([(string)$p['id'],(string)$p['name'],(string)($p['description']??''),(string)($p['status']??'Por iniciar'),json_encode($p,JSON_UNESCAPED_UNICODE)]);}
 // Keep the initiative relationship aligned with the project's single editor field.
 // Legacy projects without initiativeId are untouched.
 $unlink=$db->prepare('DELETE FROM po_initiative_projects WHERE project_id=?');
 $linkInitiative=$db->prepare('INSERT INTO po_initiative_projects(initiative_id,project_id) VALUES (?,?)');
 $validInitiative=$db->prepare('SELECT id FROM po_initiatives WHERE id=?');
 foreach($payload['projects'] as $p){
  if(!is_array($p)||empty($p['id'])||!array_key_exists('initiativeId',$p))continue;
  $projectId=(string)$p['id'];$initiative=$p['initiativeId'];
  if($initiative!==null&&$initiative!==''&&(!is_numeric($initiative)||(int)$initiative<1))throw new RuntimeException('Iniciativa inválida');
  if($initiative!==null&&$initiative!==''){$validInitiative->execute([(int)$initiative]);if(!$validInitiative->fetchColumn())throw new RuntimeException('Iniciativa no encontrada');}
  $unlink->execute([$projectId]);
  if($initiative!==null&&$initiative!=='')$linkInitiative->execute([(int)$initiative,$projectId]);
 }
 if($old){$q=$db->prepare("UPDATE po_workspace SET payload=?,revision=revision+1,updated_by=? WHERE id='main'");$q->execute([$json,$uid]);}
 else{$q=$db->prepare("INSERT INTO po_workspace(id,payload,revision,updated_by) VALUES ('main',?,1,?)");$q->execute([$json,$uid]);}
 if($controlsChanged){$db->prepare('INSERT INTO po_project_control_versions(workspace_revision,actor_id,payload) VALUES (?,?,?)')->execute([$current+1,$uid,json_encode($payload['projectControls'],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)]);logAction($db,$uid,'update','project_controls','main');}
 if($automationChanged)logAction($db,$uid,'update','automation_settings','main');
 if($catalogChanged)logAction($db,$uid,'update','alignment_catalog','main');
 logAction($db,$uid,'update','workspace','main');$db->commit();reply(200,['revision'=>$current+1]);
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();reply(500,['error'=>'No fue posible guardar']);}
}
if($action==='users' && $method==='GET'){
 if(level($role)>=3){
  // Administración, Dirección y Gerencia: estado de activación y presencia (en línea = actividad en los últimos 3 minutos sin cierre de sesión posterior).
  try{$rows=$db->query("SELECT id,name,email,role,active,avatar_animal,invitation_pending,last_login_at,last_seen_at,
   (last_seen_at IS NOT NULL AND last_seen_at>DATE_SUB(NOW(),INTERVAL 3 MINUTE) AND (last_logout_at IS NULL OR last_logout_at<last_seen_at)) online,
   NOW() server_now FROM po_users ORDER BY name")->fetchAll();}
  catch(Throwable $e){$rows=$db->query("SELECT id,name,email,role,active,avatar_animal,invitation_pending,NULL last_login_at,NULL last_seen_at,0 online,NOW() server_now FROM po_users ORDER BY name")->fetchAll();}
  if($role!=='admin'){foreach($rows as &$r){if($r['role']==='direccion')$r['role']='';}unset($r);}
 }
 else{$rows=$db->query('SELECT id,name,avatar_animal FROM po_users WHERE active=1 ORDER BY name')->fetchAll();}
 reply(200,['users'=>$rows]);
}

if($action==='users' && $method==='POST'){
 csrf();if($role!=='admin')reply(403,['error'=>'Acceso restringido']);
 $d=input();$name=trim((string)($d['name']??''));$email=strtolower(trim((string)($d['email']??'')));$newRole=(string)($d['role']??'ingeniero');
 if(mb_strlen($name)<2||mb_strlen($name)>120||!filter_var($email,FILTER_VALIDATE_EMAIL)||!in_array($newRole,['direccion','gerencia','especialista','ingeniero'],true))reply(400,['error'=>'Nombre, correo o perfil inválido']);
 $db->beginTransaction();
 try{
  $q=$db->prepare('INSERT INTO po_users(name,email,password_hash,role,invitation_pending,must_change_password) VALUES (?,?,?,?,1,1)');
  $q->execute([$name,$email,password_hash(bin2hex(random_bytes(32)),PASSWORD_DEFAULT),$newRole]);$id=(int)$db->lastInsertId();
  logAction($db,$uid,'invite','user',(string)$id);$db->commit();
 }catch(PDOException $e){if($db->inTransaction())$db->rollBack();reply(409,['error'=>($e->errorInfo[1]??0)==1062?'Ese correo ya está registrado':'No se pudo registrar el usuario']);}
 $r=issueInvite($db,$settings,$id,$name,$email);
 reply(201,inviteReply($r,$email,'Invitación enviada a '.$email));
}
if($action==='users' && $method==='PUT'){
 csrf();if($role!=='admin')reply(403,['error'=>'Acceso restringido']);
 $d=input();$id=(int)($d['id']??0);$newRole=(string)($d['role']??'');$active=$d['active']??null;$name=trim((string)($d['name']??''));
 $email=array_key_exists('email',$d)?strtolower(trim((string)$d['email'])):null;
 if($id<1||!in_array($newRole,['direccion','gerencia','especialista','ingeniero'],true)||!is_bool($active)||mb_strlen($name)<2||mb_strlen($name)>120)reply(400,['error'=>'Datos inválidos']);
 if($email!==null&&!filter_var($email,FILTER_VALIDATE_EMAIL))reply(400,['error'=>'Correo inválido']);
 try{
  if($email!==null){$q=$db->prepare("UPDATE po_users SET name=?,role=?,active=?,email=? WHERE id=? AND role<>'admin'");$q->execute([$name,$newRole,$active?1:0,$email,$id]);}
  else{$q=$db->prepare("UPDATE po_users SET name=?,role=?,active=? WHERE id=? AND role<>'admin'");$q->execute([$name,$newRole,$active?1:0,$id]);}
 }catch(PDOException $e){reply(($e->errorInfo[1]??0)==1062?409:500,['error'=>($e->errorInfo[1]??0)==1062?'Ese correo ya está registrado':'No se pudo actualizar el usuario']);}
 if($q->rowCount()===0){$check=$db->prepare("SELECT id FROM po_users WHERE id=? AND role<>'admin'");$check->execute([$id]);if(!$check->fetchColumn())reply(404,['error'=>'Usuario no encontrado']);}
 if(!$active)$db->prepare('UPDATE po_auth_tokens SET consumed_at=NOW() WHERE user_id=? AND consumed_at IS NULL')->execute([$id]);
 logAction($db,$uid,'update','user',(string)$id);reply(200,['ok'=>true]);
}
if($action==='users_resend' && $method==='POST'){
 csrf();if($role!=='admin')reply(403,['error'=>'Acceso restringido']);
 $d=input();$id=(int)($d['id']??0);$q=$db->prepare("SELECT name,email FROM po_users WHERE id=? AND active=1 AND role<>'admin'");$q->execute([$id]);$t=$q->fetch();
 if(!$t)reply(404,['error'=>'Usuario no encontrado o inactivo']);
 // Sirve para reenviar invitaciones y también para que el admin restablezca el acceso de alguien.
 $r=issueInvite($db,$settings,$id,$t['name'],$t['email']);logAction($db,$uid,'resend_invite','user',(string)$id);
 reply(200,inviteReply($r,$t['email'],'Acceso reenviado a '.$t['email']));
}
// Contraseña temporal fijada por el administrador (sin depender del correo). Obliga a cambiarla al entrar.
if($action==='users_temp_password' && $method==='POST'){
 csrf();if($role!=='admin')reply(403,['error'=>'Acceso restringido']);
 $d=input();$id=(int)($d['id']??0);$manual=trim((string)($d['password']??''));
 $q=$db->prepare("SELECT id,name,email FROM po_users WHERE id=? AND active=1 AND role<>'admin'");$q->execute([$id]);$t=$q->fetch();
 if(!$t)reply(404,['error'=>'Usuario no encontrado o inactivo']);
 if($manual!==''&&(strlen($manual)<10||strlen($manual)>128))reply(400,['error'=>'La contraseña temporal debe tener entre 10 y 128 caracteres']);
 $temp=$manual!==''?$manual:tempPassword();
 $db->prepare('UPDATE po_users SET password_hash=?,must_change_password=1,temp_password_expires_at=DATE_ADD(NOW(),INTERVAL ? HOUR) WHERE id=?')->execute([password_hash($temp,PASSWORD_DEFAULT),TEMP_HOURS,$id]);
 $db->prepare('UPDATE po_auth_tokens SET consumed_at=NOW() WHERE user_id=? AND consumed_at IS NULL')->execute([$id]);
 logAction($db,$uid,'temp_password','user',(string)$id);
 reply(200,['ok'=>true,'tempPassword'=>$temp,'hours'=>TEMP_HOURS,'email'=>$t['email'],'generated'=>$manual==='']);
}
// Eliminar: borra definitivamente si no tiene historial; si lo tiene, solo desactiva (conserva tareas e iniciativas).
if($action==='users_delete' && $method==='POST'){
 csrf();if($role!=='admin')reply(403,['error'=>'Acceso restringido']);
 $d=input();$id=(int)($d['id']??0);
 if($id===$uid)reply(400,['error'=>'No puedes eliminar tu propia cuenta']);
 $q=$db->prepare("SELECT id,name FROM po_users WHERE id=? AND role<>'admin'");$q->execute([$id]);$t=$q->fetch();
 if(!$t)reply(404,['error'=>'Usuario no encontrado']);
 // Historial en el espacio compartido (tareas, proyectos, horas) fuera de las tablas con llave foránea.
 $history=false;
 $json=$db->query("SELECT payload FROM po_workspace WHERE id='main' LIMIT 1")->fetchColumn();$payload=$json?json_decode((string)$json,true):null;
 if(is_array($payload)){unset($payload['members']);$history=strpos((string)json_encode($payload),'"user-'.$id.'"')!==false;}
 if(!$history){
  try{
   $db->beginTransaction();
   logAction($db,$uid,'delete','user',(string)$id);
   $db->prepare('DELETE FROM po_users WHERE id=?')->execute([$id]);
   $db->commit();
  }catch(PDOException $e){
   if($db->inTransaction())$db->rollBack();
   if(($e->errorInfo[1]??0)==1451)$history=true;else reply(500,['error'=>'No se pudo eliminar el usuario']);
  }
 }
 if($history){
  $db->prepare('UPDATE po_users SET active=0 WHERE id=?')->execute([$id]);
  $db->prepare('UPDATE po_auth_tokens SET consumed_at=NOW() WHERE user_id=? AND consumed_at IS NULL')->execute([$id]);
  logAction($db,$uid,'deactivate','user',(string)$id);
  reply(200,['ok'=>true,'result'=>'deactivated','message'=>$t['name'].' tiene historial (tareas o iniciativas), por eso se desactivó y se quitó del equipo en lugar de borrarse.']);
 }
 reply(200,['ok'=>true,'result'=>'deleted','message'=>$t['name'].' fue eliminado.']);
}
// Perfil de macroiniciativa: amplía la tabla de detalles existente, sin migraciones.
function macroProfileRead(array $d):array {
 $saved=json_decode((string)($d['baseline_plan']??''),true);$extra=is_array($saved)?($saved['macroProfileV1']??[]):[];
 return array_merge(['code'=>'','strategicAlignment'=>'','problemStatement'=>'','expectedBenefit'=>'','scopeText'=>'','exclusions'=>'','department'=>'','sponsorUserId'=>null,'processOwnerUserId'=>null,'cellId'=>null,'startDate'=>'','targetDate'=>'','priority'=>'Media','successCriteria'=>'','measurementPlan'=>'','resources'=>'','risks'=>'','dependencies'=>'','reviewFrequency'=>'Mensual','estimatedBudget'=>'','currency'=>'MXN'],is_array($extra)?$extra:[],[
 'code'=>$d['code']??'','department'=>$d['department']??'','problemStatement'=>$d['problem_statement']??'','expectedBenefit'=>$d['expected_benefit']??'','scopeText'=>$d['scope_text']??'','priority'=>$d['priority']??'Media','sponsorUserId'=>isset($d['sponsor_user_id'])?(int)$d['sponsor_user_id']:null,'processOwnerUserId'=>isset($d['process_owner_user_id'])?(int)$d['process_owner_user_id']:null,'cellId'=>isset($d['cell_id'])?(int)$d['cell_id']:null,'startDate'=>$d['start_date']??'','targetDate'=>$d['target_date']??''
 ]);
}
function macroProfileValidate(PDO $db,mixed $raw,string $status,?int $id=null):array {
 if(!is_array($raw))reply(400,['error'=>'Completa la ficha de macroiniciativa']);$p=[];
 $limits=['code'=>32,'strategicAlignment'=>2000,'problemStatement'=>5000,'expectedBenefit'=>5000,'scopeText'=>5000,'exclusions'=>2000,'department'=>120,'startDate'=>10,'targetDate'=>10,'priority'=>10,'successCriteria'=>2000,'measurementPlan'=>2000,'resources'=>2000,'risks'=>2000,'dependencies'=>2000,'reviewFrequency'=>60,'estimatedBudget'=>30,'currency'=>3];
 foreach($limits as $key=>$max){if(!is_string($raw[$key]??''))reply(400,['error'=>'Campo de macroiniciativa inválido']);$p[$key]=trim($raw[$key]??'');if(mb_strlen($p[$key])>$max)reply(400,['error'=>'Uno de los campos excede el máximo permitido']);}
 foreach(['strategicAlignment','problemStatement','expectedBenefit','scopeText','department','successCriteria','measurementPlan'] as $key)if($p[$key]==='')reply(400,['error'=>'Completa alineación, problema, beneficio, alcance, área y criterios de medición']);
 if($p['code']!==''&&!preg_match('/^[A-Za-z0-9_-]{2,32}$/',$p['code']))reply(400,['error'=>'Código inválido']);$p['code']=strtoupper($p['code']);
 if(!in_array($p['priority'],['Baja','Media','Alta','Crítica'],true)||$p['reviewFrequency']===''||!preg_match('/^[A-Z]{3}$/',$p['currency']))reply(400,['error'=>'Revisa prioridad, frecuencia y moneda']);
 if($p['estimatedBudget']!==''&&(!is_numeric($p['estimatedBudget'])||!is_finite((float)$p['estimatedBudget'])||(float)$p['estimatedBudget']<0))reply(400,['error'=>'Presupuesto estimado inválido']);
 foreach(['startDate','targetDate'] as $key){$v=$p[$key];if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$v)||!checkdate((int)substr($v,5,2),(int)substr($v,8,2),(int)substr($v,0,4)))reply(400,['error'=>'Indica inicio y fecha meta válidos']);}
 if($p['targetDate']<$p['startDate'])reply(400,['error'=>'La fecha meta no puede ser anterior al inicio']);
 foreach(['sponsorUserId','processOwnerUserId','cellId'] as $key){$value=$raw[$key]??null;$p[$key]=$value===null||$value===''?null:filter_var($value,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);if($p[$key]===false)reply(400,['error'=>'Responsable o célula inválido']);}
 if(!$p['sponsorUserId']||!$p['processOwnerUserId'])reply(400,['error'=>'Asigna patrocinador y responsable de resultados']);
 foreach([$p['sponsorUserId'],$p['processOwnerUserId']] as $person){$q=$db->prepare('SELECT id FROM po_users WHERE id=? AND active=1');$q->execute([$person]);if(!$q->fetchColumn())reply(400,['error'=>'El responsable seleccionado no está activo']);}
 if($p['cellId']){$q=$db->prepare("SELECT id FROM po_cells_v12 WHERE id=? AND status <> 'Archivada'");$q->execute([$p['cellId']]);if(!$q->fetchColumn())reply(400,['error'=>'La célula no está disponible']);}
 if($status!=='Planeada'){
  if(!$id)reply(400,['error'=>'Crea primero la macroiniciativa como Planeada y registra sus KPIs antes de activarla']);
  if($p['resources']===''||$p['risks']==='')reply(400,['error'=>'Antes de activar, documenta recursos y riesgos o indica por qué no aplican']);
  $q=$db->prepare('SELECT COUNT(*) FROM po_initiative_kpis_v12 WHERE initiative_id=? AND baseline IS NOT NULL AND target IS NOT NULL AND target<>baseline');$q->execute([$id]);if(!(int)$q->fetchColumn())reply(409,['error'=>'Antes de activar, registra al menos un KPI con línea base y meta']);
 }
 return $p;
}
function macroProfileWrite(PDO $db,int $id,array $p):void {
 $q=$db->prepare('SELECT baseline_plan FROM po_initiative_details_v12 WHERE initiative_id=?');$q->execute([$id]);$before=$q->fetchColumn();$stored=$before?json_decode((string)$before,true):[];
 if(!is_array($stored))$stored=['legacyBaselinePlan'=>(string)$before];$stored['macroProfileV1']=$p;$baseline=json_encode($stored,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
 if(strlen($baseline)>60000)throw new InvalidArgumentException('La ficha supera el tamaño permitido; reduce los textos');
 $values=[$p['code']?:null,$p['department'],$p['problemStatement'],$p['expectedBenefit'],$p['scopeText'],$p['priority'],$p['cellId'],$p['sponsorUserId'],$p['processOwnerUserId'],$p['startDate'],$p['targetDate'],$baseline];
 $q=$db->prepare('SELECT initiative_id FROM po_initiative_details_v12 WHERE initiative_id=?');$q->execute([$id]);
 if($q->fetchColumn()){
  $q=$db->prepare('UPDATE po_initiative_details_v12 SET code=?,department=?,problem_statement=?,expected_benefit=?,scope_text=?,priority=?,cell_id=?,sponsor_user_id=?,process_owner_user_id=?,start_date=?,target_date=?,baseline_plan=? WHERE initiative_id=?');$q->execute([...$values,$id]);
 }else{
  $q=$db->prepare("INSERT INTO po_initiative_details_v12 (initiative_id,code,department,problem_statement,expected_benefit,scope_text,priority,cell_id,sponsor_user_id,process_owner_user_id,start_date,target_date,baseline_plan,initiative_level) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'Corporativa')");$q->execute([$id,...$values]);
 }

}

if($action==='initiatives' && $method==='GET'){
 $rows=$db->query('SELECT i.id,i.title,i.objective,i.status,i.owner_id,i.created_at, GROUP_CONCAT(l.project_id SEPARATOR ",") project_ids FROM po_initiatives i LEFT JOIN po_initiative_projects l ON l.initiative_id=i.id GROUP BY i.id ORDER BY i.created_at DESC')->fetchAll();
 $details=$db->query('SELECT * FROM po_initiative_details_v12')->fetchAll();$byId=[];foreach($details as $detail)$byId[(string)$detail['initiative_id']]=$detail;
 foreach($rows as &$row){$row['profile']=macroProfileRead($byId[(string)$row['id']]??[]);}unset($row);
 reply(200,['initiatives'=>$rows]);
}
if($action==='initiatives' && $method==='POST'){
 csrf();if(level($role)<3)reply(403,['error'=>'Permiso insuficiente']);$d=input();$title=trim((string)($d['title']??''));$objective=trim((string)($d['objective']??''));$status=(string)($d['status']??'Planeada');$projects=$d['projectIds']??[];
 if(!$title||strlen($title)>190||!in_array($status,['Planeada','En ejecución','Completada','En riesgo'],true)||!is_array($projects))reply(400,['error'=>'Iniciativa inválida']);
 $profile=macroProfileValidate($db,$d['profile']??null,$status);if(trim($objective)==='')reply(400,['error'=>'Define el resultado esperado']);
 $db->beginTransaction();
 try{$q=$db->prepare('INSERT INTO po_initiatives(title,objective,status,created_by) VALUES (?,?,?,?)');$q->execute([$title,$objective,$status,$uid]);$id=(int)$db->lastInsertId();macroProfileWrite($db,$id,$profile);$db->prepare('UPDATE po_initiatives SET owner_id=? WHERE id=?')->execute([$profile['processOwnerUserId'],$id]);
 $link=$db->prepare('INSERT INTO po_initiative_projects(initiative_id,project_id) SELECT ?,id FROM po_projects WHERE id=?');
 foreach(array_unique($projects) as $p){if(is_string($p))$link->execute([$id,$p]);}
 logAction($db,$uid,'create','initiative',(string)$id);$db->commit();reply(201,['id'=>$id]);}
 catch(Throwable $e){$db->rollBack();if($e instanceof InvalidArgumentException)reply(400,['error'=>$e->getMessage()]);if($e instanceof PDOException&&$e->getCode()==='23000')reply(409,['error'=>'Código duplicado o relación inválida']);reply(500,['error'=>'No fue posible crear iniciativa']);}
}
if($action==='initiatives' && in_array($method,['PUT','DELETE'],true)){
 csrf();if(level($role)<3)reply(403,['error'=>'Permiso insuficiente']);$d=input();$id=(int)($d['id']??0);if($id<1)reply(400,['error'=>'ID inválido']);
 if($method==='DELETE'){
 // Evitar borrado en cascada de indicadores y dependientes del Bloque 2.
 $check=$db->prepare('SELECT COUNT(*) FROM po_initiative_kpis_v12 WHERE initiative_id=?');$check->execute([$id]);
 if((int)$check->fetchColumn()>0)reply(409,['error'=>'Esta iniciativa tiene KPIs. Conserva sus mediciones; no se puede eliminar.']);
 $check=$db->prepare('SELECT COUNT(*) FROM po_initiative_details_v12 WHERE parent_initiative_id=?');$check->execute([$id]);
 if((int)$check->fetchColumn()>0)reply(409,['error'=>'La iniciativa tiene dependientes departamentales y no puede eliminarse.']);
 $q=$db->prepare('DELETE FROM po_initiatives WHERE id=?');$q->execute([$id]);logAction($db,$uid,'delete','initiative',(string)$id);reply(200,['ok'=>true]);}
 $title=trim((string)($d['title']??''));$objective=trim((string)($d['objective']??''));$status=(string)($d['status']??'Planeada');$projects=$d['projectIds']??[];
 if(!$title||strlen($title)>190||!in_array($status,['Planeada','En ejecución','Completada','En riesgo'],true)||!is_array($projects))reply(400,['error'=>'Iniciativa inválida']);
 $profile=array_key_exists('profile',$d)?macroProfileValidate($db,$d['profile'],$status,$id):null;if($profile&&trim($objective)==='')reply(400,['error'=>'Define el resultado esperado']);
 $exists=$db->prepare('SELECT id FROM po_initiatives WHERE id=?');$exists->execute([$id]);if(!$exists->fetchColumn())reply(404,['error'=>'La macroiniciativa no existe']);
 $db->beginTransaction();
 try{$q=$db->prepare('UPDATE po_initiatives SET title=?,objective=?,status=? WHERE id=?');$q->execute([$title,$objective,$status,$id]);if($profile){macroProfileWrite($db,$id,$profile);$db->prepare('UPDATE po_initiatives SET owner_id=? WHERE id=?')->execute([$profile['processOwnerUserId'],$id]);}$db->prepare('DELETE FROM po_initiative_projects WHERE initiative_id=?')->execute([$id]);
 $link=$db->prepare('INSERT INTO po_initiative_projects(initiative_id,project_id) SELECT ?,id FROM po_projects WHERE id=?');foreach(array_unique($projects) as $p){if(is_string($p))$link->execute([$id,$p]);}
 logAction($db,$uid,'update','initiative',(string)$id);$db->commit();reply(200,['ok'=>true]);}
 catch(Throwable $e){$db->rollBack();if($e instanceof InvalidArgumentException)reply(400,['error'=>$e->getMessage()]);if($e instanceof PDOException&&$e->getCode()==='23000')reply(409,['error'=>'Código duplicado o relación inválida']);reply(500,['error'=>'No fue posible actualizar']);}
}

if($action==='governance') require __DIR__.'/governance.php';

if($action==='audit' && $method==='GET'){
 if($role!=='admin')reply(403,['error'=>'Solo Administración puede consultar la auditoría']);
 $limit=min(100,max(10,(int)($_GET['limit']??50)));$offset=max(0,(int)($_GET['offset']??0));
 $q=$db->prepare('SELECT l.id,l.action,l.entity_type,l.entity_id,l.created_at,u.name actor FROM po_audit_log l LEFT JOIN po_users u ON u.id=l.actor_id ORDER BY l.id DESC LIMIT ? OFFSET ?');
 $q->bindValue(1,$limit,PDO::PARAM_INT);$q->bindValue(2,$offset,PDO::PARAM_INT);$q->execute();
 reply(200,['events'=>$q->fetchAll(),'limit'=>$limit,'offset'=>$offset]);
}
reply(404,['error'=>'Ruta no encontrada']);
