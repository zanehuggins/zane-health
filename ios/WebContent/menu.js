addEventListener('DOMContentLoaded',()=>{
 const toggle=document.querySelector('.menu-toggle'),panel=document.querySelector('.side-menu'),backdrop=document.querySelector('.menu-backdrop'),closeButton=document.querySelector('.menu-close');
 if(!toggle||!panel||!backdrop||!closeButton)return;
 const close=()=>{panel.hidden=true;backdrop.hidden=true;toggle.setAttribute('aria-expanded','false');document.body.classList.remove('menu-open');toggle.focus()};
 const open=()=>{panel.hidden=false;backdrop.hidden=false;toggle.setAttribute('aria-expanded','true');document.body.classList.add('menu-open');closeButton.focus()};
 toggle.addEventListener('click',()=>panel.hidden?open():close());closeButton.addEventListener('click',close);backdrop.addEventListener('click',close);
 panel.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{panel.hidden=true;backdrop.hidden=true;toggle.setAttribute('aria-expanded','false');document.body.classList.remove('menu-open')}));
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)close()});
});
