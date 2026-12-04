const form = document.querySelector('#beta-form');
const code = document.querySelector('#code');
const enter = document.querySelector('#enter');
const show = document.querySelector('#show-code');
const status = document.querySelector('#status');
show.addEventListener('click',()=>{
    const visible=code.type==='password';
    code.type=visible?'text':'password';
    show.textContent=visible?'Ocultar':'Mostrar';
    show.setAttribute('aria-pressed',String(visible));
});
form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(enter.disabled)return;
    enter.disabled=true;
    status.classList.remove('error');
    status.textContent='Verificando acesso...';
    try {
        const response=await fetch('/beta/login',{
            method:'POST',credentials:'same-origin',cache:'no-store',
            body:new URLSearchParams({code:code.value})
        });
        const result=await response.json();
        if(!response.ok||!result.ok)throw Error(result.error||'Não foi possível entrar.');
        code.value='';
        status.textContent='Acesso autorizado. Abrindo o GameVault...';
        // Recarregar a própria URL mantém o fragmento de recuperação de senha ou de lista.
        location.reload();
    } catch(error) {
        status.classList.add('error');
        status.textContent=error instanceof TypeError?'A conexão falhou. Confira sua internet e tente novamente.':error.message;
        enter.disabled=false;
        code.focus();
    }
});
