export const editingKinds={
 seo:{label:'SEO · Ajustes protegidos',symbol:'!',help:'Las reglas SEO y los bloqueos explícitos requieren tu contraseña SEO.'},
 text:{label:'Texto editable · Haz clic',symbol:'✎',help:'Puedes actualizar este texto. Conserva las expresiones protegidas de la sección.'},
 media:{label:'Fotos y vídeos · Subir archivos',symbol:'↑',help:'Sube o reemplaza tus fotografías, portadas y vídeos en las zonas azules.'}
};
export function guidanceBadge(kind){const item=editingKinds[kind];return `<span class="editing-badge" data-editing-kind="${kind}"><span aria-hidden="true">${item.symbol}</span> ${item.label}</span>`;}
export function editingLegend(){return `<details class="editing-legend" aria-label="Guía de colores para editar"><summary>✎ Textos editables en verde · Fotos y vídeos en azul</summary><div>${Object.keys(editingKinds).map(kind=>`<div class="editing-guide" data-editing-kind="${kind}">${guidanceBadge(kind)}<p>${kind==='seo'?'Rojo: ajustes SEO o sección fijada. Los títulos y textos se editan en verde.':kind==='text'?'Verde: haz clic en cualquier título, párrafo, nombre o lista para editarlo. Se traduce al guardar.':'Azul: espacios para subir fotos y vídeos desde tu dispositivo.'}</p></div>`).join('')}</div></details>`;}
