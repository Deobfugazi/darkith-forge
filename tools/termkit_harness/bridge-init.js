(function(){function x(p,o){var r=new XMLHttpRequest();r.open('GET','/'+p+'?'+Object.keys(o||{}).map(k=>k+'='+encodeURIComponent(o[k])).join('&'),false);r.send();return r.responseText}
var calls=window.__calls=[];
window.darkith={version(){return 'hk-bridge-53'},storageGranted(){return true},
 shell(c){calls.push('shell');return x('shell',{cmd:c})},shellExec(c){calls.push('shellExec');return x('shellExec',{cmd:c})},
 shellExecT(c,s){calls.push('shellExecT');return x('shellExecT',{cmd:c,secs:s})},
 shellSetCwd(p){calls.push('shellSetCwd:'+p);return x('shellSetCwd',{p:p})},shellSetEnv(k,v){calls.push('shellSetEnv:'+k);return x('shellSetEnv',{k:k,v:v})},
 shellEnv(){return x('shellEnv')},shellHistory(){return x('shellHistory')},
 execCaps(){return x('execCaps')},execBegin(c,o){return x('execBegin',{cmd:c,opts:o})},execRead(i){return x('execRead',{id:i})},execWrite(i,d){return x('execWrite',{id:i,data:d})},execSignal(i,g){return x('execSignal',{id:i,sig:g})},execList(){return x('execList')},
 fileList(p){return x('fileList',{p:p})},fileRead(p){return x('fileRead',{p:p})},fileWrite(p,c){return x('fileWrite',{p:p,c:c})},fileStat(p){return x('fileStat',{p:p})},fileDirs(p){return x('fileDirs',{p:p})},fileDelete(p){return x('fileDelete',{p:p})},fileMove(a,d){return x('fileMove',{p:a,d:d})},fileCopy(a,d){return x('fileCopy',{p:a,d:d})},
 memInfo(){return JSON.stringify({totalMB:3700,availMB:1400})}};})();
