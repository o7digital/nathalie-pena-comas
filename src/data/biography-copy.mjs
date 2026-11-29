import biography from './biography.json' with {type:'json'};
import localized from './localized.json' with {type:'json'};

export const biographyLabels={countries:'Países',roles:'Papeles y obras',festivals:'Festivales',venues:'Salas y teatros',orchestras:'Orquestas',conductors:'Directores',collaborators:'Artistas',voiceTeachers:'Maestros de canto',pianoTeacher:'Maestro de piano',masterclasses:'Clases magistrales',spirituosiTourCountries:'Giras de Spirituosi',broadcasts:'Retransmisiones',soberanoYears:'Años de los Premios Soberano'};
export function biographyCopy(locale){
 const regions=new Intl.DisplayNames([locale],{type:'region'}),list=new Intl.ListFormat(locale,{style:'long',type:'conjunction'});
 const country=code=>code==='England'?({es:'Inglaterra',en:'England'}[locale]||localized[locale]?.England||'England'):regions.of(code)??code;
 return Object.fromEntries(Object.keys(biographyLabels).map(key=>{
  const value=biography[key];
  const values=['countries','spirituosiTourCountries'].includes(key)?value.map(country):key==='roles'?value.map(entry=>`${entry.role} (${entry.work})`):value;
  return [key,Array.isArray(values)?list.format(values.map(String)):values];
 }));
}
