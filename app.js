
const $=id=>document.getElementById(id);
const ROLES={fait:'Table de faits',dim:'Table de dimension',date:'Table de dates'};
function add(n='',r='fait',c=''){const d=document.createElement('div');d.className='t';
d.innerHTML='<div class="row"><div><label>Nom exact de la table<input class="n"></label></div><div><label>Rôle<select class="r"><option value="fait">Table de faits (transactions)</option><option value="dim">Table de dimension (employés, produits…)</option><option value="date">Table de dates</option></select></label></div></div><label>Colonnes (virgule, point-virgule ou tabulation)<textarea class="c" rows="2"></textarea></label><button class="rm">Retirer</button>';
d.querySelector('.n').value=n;d.querySelector('.r').value=r;d.querySelector('.c').value=c;$('tables').append(d)}
$('tables').onclick=e=>{if(e.target.matches('.rm'))e.target.closest('.t').remove()};
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_\-.]/g,' ');
const has=(s,re)=>re.test(norm(s));
function kind(c){
if(has(c,/\b(id|code|cle|key|numero|no|num)\b/))return'id';
if(has(c,/\bdate\b|\bjour\b|\bday\b/))return'date';
if(has(c,/\b(annee|year|mois|month|trimestre|quarter|semaine|week)\b/))return'cal';
if(has(c,/montant|vente|revenu|cout|cost|amount|sales|quantite|qty|heures|duree|salaire|total|profit|marge|don|paiement|depense/))return'num';
if(has(c,/prix|price|taux|rate|age|score|note|delai|duration|satisfaction/))return'avg';
if(has(c,/statut|status|etat|state|resolu|actif|active/))return'status';
return'cat'}
const q=s=>"'"+s.replace(/'/g,"''")+"'";
const ref=(t,c)=>q(t)+'['+c.replace(/]/g,']]')+']';
function parse(){const out=[];
for(const d of $('tables').children){
const n=d.querySelector('.n').value.trim(),r=d.querySelector('.r').value;
const cols=d.querySelector('.c').value.split(/[,;\t\n]+/).map(x=>x.trim()).filter(Boolean);
if(n&&cols.length)out.push({n,r,cols,k:Object.fromEntries(cols.map(c=>[c,kind(c)]))})}
return out}
const esc=s=>s.replace(/[&<>]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[x]));
function relations(T){const rel=[];
const keyOf=(t,c)=>norm(c).replace(/\b(id|code|cle|key|numero|no|num)\b/g,'').trim();
for(const f of T.filter(t=>t.r==='fait'))for(const d of T.filter(t=>t.r!=='fait'))
for(const fc of f.cols)for(const dc of d.cols){
const ok=d.r==='date'?(kind(fc)==='date'&&kind(dc)==='date'):(norm(fc)===norm(dc)&&kind(fc)==='id');
if(ok)rel.push({f:f.n,fc,d:d.n,dc,sure:true})
else if(d.r!=='date'&&kind(fc)==='id'&&kind(dc)==='id'&&keyOf(f.n,fc)&&keyOf(f.n,fc)===keyOf(d.n,dc))rel.push({f:f.n,fc,d:d.n,dc,sure:false})}
return rel}
function build(T){
const facts=T.filter(t=>t.r==='fait'),dates=T.filter(t=>t.r==='date'),dims=T.filter(t=>t.r==='dim');
const base=[],kpi=[],vis=[],needs=[],warn=[],seen={};
const nm=s=>{s=s.replace(/[\[\]]/g,'');seen[s]=(seen[s]||0)+1;return seen[s]>1?s+' '+seen[s]:s};
if(!facts.length)warn.push('Aucune table de faits : les mesures ont besoin d’une table de transactions.');
if(!dates.length)warn.push('Aucune table de dates : sans elle, les comparaisons dans le temps (année précédente, cumul annuel) ne sont pas fiables. Créez-en une et marquez-la comme table de dates.');
const rels=relations(T);
facts.forEach(f=>{
const b0=base.length,k0=kpi.length;
const nums=f.cols.filter(c=>f.k[c]==='num'),avgs=f.cols.filter(c=>f.k[c]==='avg'),ids=f.cols.filter(c=>f.k[c]==='id'),sts=f.cols.filter(c=>f.k[c]==='status');
const fd=f.cols.find(c=>f.k[c]==='date');
const dt=dates[0],dcol=dt&&(dt.cols.find(c=>kind(c)==='date'));
const lowVal=c=>/nom|name|prenom|adresse|address|courriel|email|telephone|phone|description|commentaire/.test(norm(c));
const dimCats=[];dims.forEach(d=>{const cs=d.cols.filter(c=>d.k[c]==='cat');cs.sort((a,b)=>lowVal(a)-lowVal(b));cs.slice(0,2).forEach(c=>dimCats.push([d.n,c]))});
const rows=nm('Nb transactions '+f.n);base.push([rows,'COUNTROWS ( '+q(f.n)+' )','Fiable']);
ids.forEach(c=>base.push([nm('Nb distinct '+c),'DISTINCTCOUNT ( '+ref(f.n,c)+' )','Hypothèse : '+c+' identifie une entité à compter']));
nums.forEach(c=>{
const t=nm('Total '+c);base.push([t,'SUM ( '+ref(f.n,c)+' )','Hypothèse : colonne numérique']);
base.push([nm('Moyenne '+c),'AVERAGE ( '+ref(f.n,c)+' )','Hypothèse : colonne numérique']);
base.push([nm('Max '+c),'MAX ( '+ref(f.n,c)+' )','Hypothèse : colonne numérique']);
kpi.push([nm(c+' par transaction'),'DIVIDE ( ['+t+'], ['+rows+'] )','Quelle est la taille typique d’une transaction ?']);
if(dimCats[0]){const [dn,dc]=dimCats[0];
kpi.push([nm('Part de '+c+' par '+dc),'DIVIDE ( ['+t+'], CALCULATE ( ['+t+'], ALLSELECTED ( '+ref(dn,dc)+' ) ) )','Qui concentre '+c+' ? Dépend d’une relation '+f.n+' vers '+dn+'.']);
vis.push('Barres triées : ['+t+'] par '+dc+' ('+dn+')');
const col=ref(dn,dc),cum=nm('% cumulé '+c+' par '+dc);
kpi.push([cum,'VAR v = ['+t+']\nVAR tab =\n    CALCULATETABLE (\n        ADDCOLUMNS ( VALUES ( '+col+' ), "@v", ['+t+'] ),\n        ALLSELECTED ( '+col+' )\n    )\nRETURN\n    IF ( NOT ISBLANK ( v ), DIVIDE ( SUMX ( FILTER ( tab, [@v] >= v ), [@v] ), SUMX ( tab, [@v] ) ) )','Pareto : format pourcentage. Suppose des valeurs positives.']);
kpi.push([nm('Classe ABC '+c+' par '+dc),'VAR p = ['+cum+']\nRETURN\n    SWITCH ( TRUE (), ISBLANK ( p ), BLANK (), p <= 0.8, "A", p <= 0.95, "B", "C" )','Seuils 80 % et 95 % à ajuster selon votre contexte.']);
vis.push('Pareto (histogramme et courbe) : ['+t+'] par '+dc+', trié décroissant, avec ['+cum+'] en ligne');
needs.push('Repérer les '+dc+' qui concentrent la plus grande part de '+c+' et ceux qui traînent.')}
if(dcol){const D=ref(dt.n,dcol);
kpi.push([nm(c+' cumul annuel'),'TOTALYTD ( ['+t+'], '+D+' )','Où en est-on depuis le début de l’année ?']);
const py=nm(c+' année précédente');
kpi.push([py,'CALCULATE ( ['+t+'], SAMEPERIODLASTYEAR ( '+D+' ) )','Hypothèse : table de dates reliée et marquée comme telle']);
kpi.push([nm('Variation '+c+' vs année précédente'),'DIVIDE ( ['+t+'] - ['+py+'], ['+py+'] )','Hypothèse : à afficher en pourcentage']);
kpi.push([nm('Indicateur SVG '+c),'VAR r = DIVIDE ( ['+t+'] - ['+py+'], ['+py+'] )\nVAR coul = IF ( r >= 0, "green", "red" )\nRETURN\n    IF (\n        NOT ISBLANK ( r ),\n        "data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'90\' height=\'24\'><circle cx=\'10\' cy=\'12\' r=\'6\' fill=\'" & coul\n            & "\'/><text x=\'22\' y=\'16\' font-size=\'12\' fill=\'" & coul & "\'>" & FORMAT ( r, "+0.0%;-0.0%" ) & "</text></svg>"\n    )','Définir la catégorie de données sur « URL de l’image ». Vert = hausse : à inverser pour des coûts.']);
kpi.push([nm(c+' moyenne mobile 3 mois'),'DIVIDE ( CALCULATE ( ['+t+'], DATESINPERIOD ( '+D+', MAX ( '+D+' ), -3, MONTH ) ), 3 )','Moyenne mensuelle sur 3 mois : à lire par mois, avec au moins 3 mois d’historique.']);
vis.push('Courbe : ['+t+'] par mois, avec l’année précédente en comparaison');
needs.push('Suivre si '+c+' progresse ou recule d’une période à l’autre et expliquer les creux.')}
vis.push('Carte : ['+t+'] avec variation')});
avgs.forEach(c=>base.push([nm('Moyenne '+c),'AVERAGE ( '+ref(f.n,c)+' )','Hypothèse : colonne numérique']));
sts.forEach(c=>{kpi.push([nm('Part des transactions par '+c),'DIVIDE ( ['+rows+'], CALCULATE ( ['+rows+'], ALLSELECTED ( '+ref(f.n,c)+' ) ) )','Quel est le poids de chaque '+c+' ? Format pourcentage.']);
vis.push('Anneau ou barres : transactions par '+c);
needs.push('Mesurer la part des transactions dans chaque statut ('+c+') et agir sur les bloquées.')});
const fds=f.cols.filter(c=>f.k[c]==='date');
if(dt&&fds.length>1)warn.push('« '+f.n+' » a plusieurs dates ('+fds.join(', ')+') : une seule relation avec '+dt.n+' peut être active. Les mesures temporelles suivent la relation active ; utilisez USERELATIONSHIP pour les autres.');
if(!nums.length)needs.push('« '+f.n+' » n’a pas de valeur à additionner reconnue : analysez les volumes et les répartitions.');
if(dims.length&&!rels.some(r=>r.f===f.n))warn.push('Aucune relation détectée entre « '+f.n+' » et vos dimensions : vérifiez que les colonnes clés portent le même nom.');
for(const x of [...base.slice(b0),...kpi.slice(k0)])x[3]=f.n;
});
dims.forEach(d=>{const idc=d.cols.find(c=>d.k[c]==='id');
if(idc)base.push([nm('Nb '+d.n),'DISTINCTCOUNT ( '+ref(d.n,idc)+' )','Hypothèse : '+idc+' est la clé de '+d.n,d.n]);
const dc=d.cols.filter(c=>d.k[c]==='cat'&&!/nom|name|prenom|adresse|address|courriel|email|telephone|phone/.test(norm(c)))[0];if(dc)vis.push('Segmenteur : '+dc+' ('+d.n+')')});
const dt0=dates[0];if(dt0)vis.push('Segmenteur : année et mois depuis '+dt0.n);
return {base,kpi,vis,needs,warn,rels}}
$('go').onclick=()=>{const T=parse();
if(!T.length){$('out').innerHTML='<p class="w">Ajoutez au moins une table avec son nom et ses colonnes.</p>';return}
const R=build(T);
const FN=['TOTALYTD','SAMEPERIODLASTYEAR','DATESINPERIOD','ALLSELECTED','CALCULATETABLE','CALCULATE','DIVIDE','DISTINCTCOUNT','SWITCH'];
const refs=f=>{const l=FN.filter(x=>new RegExp('\\b'+x+' \\(').test(f));return l.length?'<p><small>Référence : '+l.map(x=>'<a href="https://dax.guide/'+x.toLowerCase()+'/" target="_blank" rel="noopener">'+x+'</a>').join(' · ')+'</small></p>':''};
ALL=[...R.base,...R.kpi];R_KPI=new Set(R.kpi);
const card=m=>{const [n,f,note]=m;return '<article><label><input type="checkbox" class="sel" checked style="width:auto" data-i="'+ALL.indexOf(m)+'"> Exporter</label><br><strong>'+esc(n)+'</strong>'+(note?'<span class="tag">'+(/^Fiable/.test(note)?'Fiable':/^Hypothèse/.test(note)?'Hypothèse':'Info')+'</span><br><small>'+esc(note)+'</small>':'')+'<pre>'+esc(n+' =\n'+f)+'</pre><button class="copy">Copier</button>'+refs(f)+'</article>'};
const ul=a=>a.length?'<ul>'+[...new Set(a)].map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p>Rien à proposer avec ces colonnes.</p>';
const rl=R.rels.length?'<ul>'+R.rels.map(r=>'<li>'+esc(r.f+'['+r.fc+'] → '+r.d+'['+r.dc+']'+(r.sure?'':' (à confirmer)'))+'</li>').join('')+'</ul>':'<p>Aucune relation détectée.</p>';
$('out').innerHTML='<p><button class="p tm">Générer le script TMDL</button></p><div id="tm"></div>'+(R.warn.length?'<h2>À vérifier</h2>'+ul(R.warn):'')+'<h2>Relations probables</h2>'+rl+'<h2>Besoins d’affaires</h2>'+ul(R.needs)+'<h2>KPI décisionnels</h2>'+(R.kpi.map(card).join('')||'<p>Aucune valeur additive reconnue.</p>')+'<h2>Mesures de base</h2>'+R.base.map(card).join('')+'<h2>Visuels recommandés</h2>'+ul(R.vis)+'<p>Ces propositions viennent des noms de colonnes : testez-les dans Power BI avant de les adopter.</p><p>Pour aller plus loin : <a href="https://dax.do/" target="_blank" rel="noopener">essayer une requête sur dax.do</a> (modèle d’exemple) · <a href="https://www.sqlbi.com/topics/power-bi/" target="_blank" rel="noopener">articles SQLBI</a></p>'};
let ALL=[];
function tmdl(){
const pick=new Set([...$('out').querySelectorAll('.sel')].filter(x=>x.checked).map(x=>ALL[x.dataset.i]));
for(const m of pick)for(const o of ALL)if(o!==m&&m[1].includes('['+o[0]+']'))pick.add(o);
const by={};for(const m of ALL)if(pick.has(m))(by[m[3]]=by[m[3]]||[]).push(m);
if(!pick.size)return'';
const id=x=>"'"+x.replace(/'/g,"''")+"'";
let o='createOrReplace\n';
for(const t in by){o+='\n\tref table '+id(t)+'\n';
for(const m of by[t]){const [n,f,note]=m,l=f.split('\n');
o+='\n'+(note?'\t\t/// '+note+'\n':'')+'\t\tmeasure '+id(n)+' ='+(l.length>1?'\n'+l.map(x=>'\t\t\t\t'+x).join('\n'):' '+f)+'\n';
if(/^Indicateur SVG/.test(n))o+='\t\t\tdataCategory: ImageUrl\n';
else if(!/^Classe ABC/.test(n))o+='\t\t\tformatString: '+(/^(Part|Variation|% cumulé)/.test(n)?'0.0%':/^Nb /.test(n)?'#,0':'#,0.00')+'\n';
o+='\t\t\tdisplayFolder: '+(R_KPI.has(m)?'KPI':'Base')+'\n'}}
return o}
let R_KPI=new Set();
async function showTmdl(){const s=tmdl(),z=$('tm');
if(!s){z.innerHTML='<p class="w">Cochez au moins une mesure.</p>';return}
z.innerHTML='<p>Dans Power BI Desktop : vue TMDL, collez le script, cliquez sur « Aperçu », puis « Appliquer ». Une mesure existante du même nom sera remplacée.</p><textarea id="ta" rows="14" readonly aria-label="Script TMDL"></textarea><button id="cp">Copier le script</button><button id="dl" hidden>Télécharger</button>';
$('ta').value=s;
$('cp').onclick=async()=>{try{await navigator.clipboard.writeText(s);$('cp').textContent='Copié'}catch{$('ta').select();$('cp').textContent='Sélectionné : Ctrl+C'}};
$('dl').hidden=false;
$('dl').onclick=()=>{const u=URL.createObjectURL(new Blob([s],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download='mesures.tmdl';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}}
$('out').onclick=async e=>{
if(e.target.matches('.tm'))return showTmdl();
if(!e.target.matches('.copy'))return;const pre=e.target.previousElementSibling;
try{await navigator.clipboard.writeText(pre.textContent);e.target.textContent='Copié'}catch{getSelection().selectAllChildren(pre);e.target.textContent='Sélectionné : Ctrl+C'}};
$('add').onclick=()=>add();
$('ex').onclick=()=>{$('tables').innerHTML='';
add('Calendrier','date','Date, Année, Mois, Trimestre');
add('Employés','dim','ID Employé, Nom, Département, Poste, Ville');
add('Transactions','fait','ID Transaction, ID Employé, Date, Montant, Quantité, Statut');
$('go').click()};
add();
