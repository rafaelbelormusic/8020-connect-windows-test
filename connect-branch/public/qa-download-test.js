const xml='<?xml version="1.0"?><score-partwise version="4.0"><part-list/></score-partwise>';
const blob=()=>URL.createObjectURL(new Blob([xml],{type:'application/vnd.recordare.musicxml+xml'}));
document.getElementById('open').onclick=()=>window.open(blob(),'_blank');
document.getElementById('link').onclick=()=>{const a=document.createElement('a');a.href=blob();a.download='Test-Noten.musicxml';document.body.append(a);a.click();a.remove();};
