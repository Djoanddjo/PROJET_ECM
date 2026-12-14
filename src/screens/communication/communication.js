/* ============================================================================
   GESCOLA · Communication parents : messagerie, traduction, appel WebRTC
   ============================================================================ */

/* =======================================================================
   COMMUNICATION PARENTS — MESSAGERIE
   ======================================================================= */

// Modèles de messages traduits à l'avance (fiable, 100% hors-ligne).
const COMM_TEMPLATES = {
  convocation: {
    fr:"Vous êtes convié(e) à une réunion à l'école le [date] à [heure]. Merci de confirmer votre présence.",
    en:"You are invited to a meeting at school on [date] at [time]. Please confirm your attendance.",
    es:"Está invitado/a a una reunión en la escuela el [fecha] a las [hora]. Por favor confirme su asistencia.",
    de:"Sie sind zu einem Treffen in der Schule am [Datum] um [Uhrzeit] eingeladen. Bitte bestätigen Sie Ihre Teilnahme.",
    zh:"您被邀请参加学校于[日期][时间]举行的会议。请确认是否出席。"
  },
  absence: {
    fr:"Nous vous informons que votre enfant a été signalé absent aujourd'hui. Merci de nous contacter pour plus d'informations.",
    en:"We would like to inform you that your child was reported absent today. Please contact us for more information.",
    es:"Le informamos de que su hijo/a ha sido registrado/a como ausente hoy. Por favor contáctenos para más información.",
    de:"Wir möchten Sie darüber informieren, dass Ihr Kind heute als abwesend gemeldet wurde. Bitte kontaktieren Sie uns für weitere Informationen.",
    zh:"我们通知您,您的孩子今天被记录为缺席。请联系我们了解更多信息。"
  },
  annonce: {
    fr:"Chers parents, veuillez noter cette annonce importante de l'établissement.",
    en:"Dear parents, please note this important announcement from the school.",
    es:"Estimados padres, tomen nota de este importante anuncio del centro escolar.",
    de:"Liebe Eltern, bitte beachten Sie diese wichtige Mitteilung der Schule.",
    zh:"尊敬的家长,请注意学校的这一重要通知。"
  },
  urgent: {
    fr:"ALERTE URGENTE : merci de contacter immédiatement l'établissement concernant votre enfant.",
    en:"URGENT ALERT: please contact the school immediately regarding your child.",
    es:"ALERTA URGENTE: por favor contacte inmediatamente con el centro escolar respecto a su hijo/a.",
    de:"DRINGENDE WARNUNG: Bitte kontaktieren Sie die Schule umgehend bezüglich Ihres Kindes.",
    zh:"紧急提醒:请立即就您孩子的情况联系学校。"
  }
};

// Petit dictionnaire embarqué pour une traduction mot-à-mot approximative,
// hors-ligne, du texte libre (source supposée en français). Volontairement
// limité : ce n'est pas un service de traduction professionnel.
const COMM_MINI_DICT = {
  "bonjour":{en:"hello", es:"hola", de:"hallo", zh:"你好"},
  "merci de":{en:"please", es:"por favor", de:"bitte", zh:"请"},
  "merci":{en:"thank you", es:"gracias", de:"danke", zh:"谢谢"},
  "réunion":{en:"meeting", es:"reunión", de:"Treffen", zh:"会议"},
  "école":{en:"school", es:"escuela", de:"Schule", zh:"学校"},
  "enfant":{en:"child", es:"niño/a", de:"Kind", zh:"孩子"},
  "parent":{en:"parent", es:"padre/madre", de:"Elternteil", zh:"家长"},
  "absent":{en:"absent", es:"ausente", de:"abwesend", zh:"缺席"},
  "présent":{en:"present", es:"presente", de:"anwesend", zh:"出席"},
  "classe":{en:"class", es:"clase", de:"Klasse", zh:"班级"},
  "note":{en:"grade", es:"nota", de:"Note", zh:"成绩"},
  "examen":{en:"exam", es:"examen", de:"Prüfung", zh:"考试"},
  "devoir":{en:"homework", es:"tarea", de:"Hausaufgabe", zh:"作业"},
  "aujourd'hui":{en:"today", es:"hoy", de:"heute", zh:"今天"},
  "demain":{en:"tomorrow", es:"mañana", de:"morgen", zh:"明天"},
  "urgent":{en:"urgent", es:"urgente", de:"dringend", zh:"紧急"},
  "bien":{en:"well", es:"bien", de:"gut", zh:"好"},
  "heure":{en:"time", es:"hora", de:"Uhrzeit", zh:"时间"},
  "date":{en:"date", es:"fecha", de:"Datum", zh:"日期"},
  "madame":{en:"Madam", es:"Señora", de:"Frau", zh:"女士"},
  "monsieur":{en:"Sir", es:"Señor", de:"Herr", zh:"先生"}
};

function escapeRegExp(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function translateApprox(text, targetLang){
  if(targetLang === "fr") return text;
  let out = text;
  Object.keys(COMM_MINI_DICT).sort((a,b) => b.length - a.length).forEach(key => {
    const repl = COMM_MINI_DICT[key][targetLang];
    if(!repl) return;
    out = out.replace(new RegExp("\\b" + escapeRegExp(key) + "\\b", "gi"), repl);
  });
  return out;
}

// Contacts : dérivés des parents réellement inscrits (pas de lecture des
// contacts de l'appareil — impossible sans action explicite du navigateur).
const MANUAL_CONTACTS = [];
function getContacts(){
  const fromStudents = STUDENTS.map(s => ({
    id: "P-" + s.id,
    label: (s.pere || s.mere || ("Parent de " + s.prenom + " " + s.nom)) + " (" + s.classe + ")",
    info: s.telParent || s.emailParent || "—"
  }));
  return fromStudents.concat(MANUAL_CONTACTS);
}

const commSelected = new Set();
let commAttachments = [];
const MESSAGES = [];

function renderContacts(){
  const list = document.getElementById("commContactList");
  const contacts = getContacts();
  if(contacts.length === 0){
    list.innerHTML = "<li class='comm-contact-empty'>" + t("comm_no_contacts") + "</li>";
    return;
  }
  list.innerHTML = contacts.map(c =>
    "<li data-id='" + c.id + "' class='" + (commSelected.has(c.id) ? "checked" : "") + "'>" +
      "<input type='checkbox'" + (commSelected.has(c.id) ? " checked" : "") + "> " +
      "<span>" + c.label + " — <span style='color:var(--ink-soft);'>" + c.info + "</span></span>" +
    "</li>"
  ).join("");
  list.querySelectorAll("li[data-id]").forEach(li => {
    li.addEventListener("click", () => {
      const id = li.getAttribute("data-id");
      if(commSelected.has(id)) commSelected.delete(id); else commSelected.add(id);
      renderContacts();
    });
  });
}

function renderAttachments(){
  const el = document.getElementById("commAttachList");
  if(commAttachments.length === 0){ el.innerHTML = ""; return; }
  el.innerHTML = commAttachments.map((a, i) =>
    "<span class='comm-attach-chip'>" + a.icon + " " + a.name + " ✕</span>"
  ).join("");
  el.querySelectorAll(".comm-attach-chip").forEach((chip, i) => {
    chip.style.cursor = "pointer";
    chip.title = "Cliquer pour retirer";
    chip.addEventListener("click", () => { commAttachments.splice(i,1); renderAttachments(); });
  });
}

function handleAttachInput(input, icon){
  input.onchange = () => {
    Array.from(input.files).forEach(file => {
      commAttachments.push({name:file.name, url:URL.createObjectURL(file), icon});
    });
    input.value = "";
    renderAttachments();
  };
}

function renderThread(){
  const el = document.getElementById("commThread");
  if(MESSAGES.length === 0){
    el.innerHTML = "<p style='color:var(--ink-soft);font-size:13px;'>" + t("comm_no_messages") + "</p>";
    return;
  }
  el.innerHTML = MESSAGES.slice().reverse().map(m =>
    "<div class='comm-msg'>" +
      "<div class='comm-msg-meta'>" + m.date + " · Destinataires : " + m.recipients.join(", ") + " · Langue : " + m.langLabel + "</div>" +
      "<div class='comm-msg-body'>" + m.body.replace(/</g,"&lt;") + "</div>" +
      (m.attachments.length
        ? "<div class='comm-msg-attach'>" + m.attachments.map(a => "<a href='" + a.url + "' target='_blank' rel='noopener'>" + a.icon + " " + a.name + "</a>").join(" · ") + "</div>"
        : "") +
    "</div>"
  ).join("");
}

function renderComm(sectionKey, sectionLabel, sectionHash, badgeText){
  sectionKey = sectionKey || "primaire";
  sectionLabel = sectionLabel || "Primaire";
  sectionHash = sectionHash || "#/section/primaire";
  badgeText = badgeText || (sectionLabel + " · Module");
  document.getElementById("commBadge").textContent = badgeText + " — " + t("suffix_comm");
  renderBreadcrumb(document.getElementById("breadcrumbComm"), [
    {label:t("accueil"), hash:"#/"},
    {label:sectionLabel, hash:sectionHash},
    {label:t("suffix_comm"), hash:null}
  ]);
  document.getElementById("backFromComm").onclick = () => goBack(sectionHash);

  commSelected.clear();
  commAttachments = [];
  renderContacts();
  renderAttachments();
  renderThread();

  document.getElementById("commAddContactBtn").onclick = () => {
    const name = document.getElementById("commNewContactName").value.trim();
    const info = document.getElementById("commNewContactInfo").value.trim();
    if(!name){ showToast(t("comm_toast_name_required")); return; }
    MANUAL_CONTACTS.push({id:"M-" + Date.now(), label:name, info: info || "—"});
    document.getElementById("commNewContactName").value = "";
    document.getElementById("commNewContactInfo").value = "";
    renderContacts();
  };

  handleAttachInput(document.getElementById("commAttachImage"), "🖼️");
  handleAttachInput(document.getElementById("commAttachVideo"), "🎬");
  handleAttachInput(document.getElementById("commAttachPdf"), "📄");

  const templateSel = document.getElementById("commTemplate");
  const langSel = document.getElementById("commLangue");
  const body = document.getElementById("commMessageBody");

  function applyTemplate(){
    if(templateSel.value){
      body.value = COMM_TEMPLATES[templateSel.value][langSel.value];
    }
  }
  templateSel.onchange = applyTemplate;
  langSel.onchange = applyTemplate;

  document.getElementById("commTranslateBtn").onclick = () => {
    if(templateSel.value){
      applyTemplate();
      showToast(t("comm_toast_template_done"));
      return;
    }
    if(!body.value.trim()){ showToast(t("comm_toast_write_first")); return; }
    body.value = translateApprox(body.value, langSel.value);
    showToast(t("comm_toast_translation_done"));
  };

  const langLabels = {fr:"Français", en:"Anglais", es:"Espagnol", de:"Allemand", zh:"Chinois"};

  document.getElementById("commSendBtn").onclick = () => {
    if(commSelected.size === 0){ showToast(t("comm_toast_recipients_required")); return; }
    if(!body.value.trim() && commAttachments.length === 0){ showToast(t("comm_toast_message_required")); return; }
    const contacts = getContacts();
    const recipients = contacts.filter(c => commSelected.has(c.id)).map(c => c.label);
    MESSAGES.push({
      date: new Date().toLocaleString("fr-FR"),
      recipients, body: body.value,
      langLabel: langLabels[langSel.value],
      attachments: commAttachments.slice()
    });
    body.value = "";
    commAttachments = [];
    templateSel.value = "";
    renderAttachments();
    renderThread();
    showToast(t("comm_toast_sent") + " " + recipients.length + " " + t("comm_toast_sent_suffix"));
  };

  setupCommCall();
  showScreen("screen-comm");
}

/* ---- appel audio / vidéo (WebRTC, signalisation manuelle par code) ---- */
function setupCommCall(){
  let pc = null;
  let localStream = null;
  const localVideo = document.getElementById("commLocalVideo");
  const remoteVideo = document.getElementById("commRemoteVideo");
  const codeZone = document.getElementById("commCallCodeZone");
  const hangupBtn = document.getElementById("commCallHangupBtn");

  function waitIceComplete(peer){
    return new Promise(resolve => {
      if(peer.iceGatheringState === "complete"){ resolve(); return; }
      function check(){
        if(peer.iceGatheringState === "complete"){
          peer.removeEventListener("icegatheringstatechange", check);
          resolve();
        }
      }
      peer.addEventListener("icegatheringstatechange", check);
    });
  }

  function newPeerConnection(){
    const peer = new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});
    peer.ontrack = (e) => { remoteVideo.srcObject = e.streams[0]; };
    return peer;
  }

  async function startCall(withVideo){
    try{
      localStream = await navigator.mediaDevices.getUserMedia({audio:true, video:withVideo});
    } catch(err){
      showToast(t("webrtc_mic_error") + " " + err.message);
      return;
    }
    localStream.srcObject = localStream;
    pc = newPeerConnection();
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIceComplete(pc);
    const code = btoa(JSON.stringify(pc.localDescription));
    codeZone.style.display = "block";
    codeZone.innerHTML =
      "<p style='font-size:12px;color:var(--ink-soft);margin:0 0 6px;'>" + t("comm_webrtc_step1") + "</p>" +
      "<textarea readonly>" + code + "</textarea>" +
      "<p style='font-size:12px;color:var(--ink-soft);margin:10px 0 6px;'>" + t("comm_webrtc_step2") + "</p>" +
      "<textarea id='commAnswerInput' placeholder='" + t("comm_webrtc_placeholder") + "'></textarea>" +
      "<div class='comm-call-actions'><button type='button' class='btn primary' id='commConnectBtn'>" + t("comm_call_join") + "</button></div>";
    document.getElementById("commConnectBtn").onclick = async () => {
      try{
        const answer = JSON.parse(atob(document.getElementById("commAnswerInput").value.trim()));
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        showToast(t("webrtc_connected"));
      } catch(err){
        showToast(t("webrtc_invalid_response"));
      }
    };
    hangupBtn.disabled = false;
  }

  function joinCall(){
    codeZone.style.display = "block";
    codeZone.innerHTML =
      "<p style='font-size:12px;color:var(--ink-soft);margin:0 0 6px;'>" + t("comm_webrtc_paste_code") + "</p>" +
      "<textarea id='commOfferInput' placeholder='Collez le code reçu ici'></textarea>" +
      "<div class='comm-call-actions'>" +
        "<button type='button' class='btn ghost' id='commAnswerAudioBtn'>Répondre (audio)</button>" +
        "<button type='button' class='btn ghost' id='commAnswerVideoBtn'>Répondre (audio + vidéo)</button>" +
      "</div>";
    async function answerWith(withVideo){
      let offer;
      try{
        offer = JSON.parse(atob(document.getElementById("commOfferInput").value.trim()));
      } catch(err){ showToast(t("webrtc_invalid_code")); return; }
      try{
        localStream = await navigator.mediaDevices.getUserMedia({audio:true, video:withVideo});
      } catch(err){
        showToast(t("webrtc_mic_error") + " " + err.message);
        return;
      }
      localVideo.srcObject = localStream;
      pc = newPeerConnection();
      localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitIceComplete(pc);
      const code = btoa(JSON.stringify(pc.localDescription));
      codeZone.innerHTML =
        "<p style='font-size:12px;color:var(--ink-soft);margin:0 0 6px;'>" + t("comm_webrtc_answer_step") + "</p>" +
        "<textarea readonly>" + code + "</textarea>";
      hangupBtn.disabled = false;
      showToast(t("webrtc_response_generated"));
    }
    document.getElementById("commAnswerAudioBtn").onclick = () => answerWith(false);
    document.getElementById("commAnswerVideoBtn").onclick = () => answerWith(true);
  }

  function hangup(){
    if(pc){ pc.close(); pc = null; }
    if(localStream){ localStream.getTracks().forEach(t => t.stop()); localStream = null; }
    localVideo.srcObject = null;
    remoteVideo.srcObject = null;
    codeZone.style.display = "none";
    codeZone.innerHTML = "";
    hangupBtn.disabled = true;
  }

  document.getElementById("commCallAudioBtn").onclick = () => startCall(false);
  document.getElementById("commCallVideoBtn").onclick = () => startCall(true);
  document.getElementById("commCallJoinBtn").onclick = joinCall;
  hangupBtn.onclick = hangup;
}
