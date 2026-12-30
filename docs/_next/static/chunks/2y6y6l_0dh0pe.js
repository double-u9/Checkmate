(()=>{"use strict";(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,3904,a=>{let b=["","P","N","B","R","Q","K","p","n","b","r","q","k"];function c(a,b){let c=Math.max(a.w,a.h)/b;if(c<=1)return a;let d=Math.max(1,Math.round(a.w/c)),e=Math.max(1,Math.round(a.h/c)),f=new Float32Array(d*e);for(let b=0;b<e;b++){let c=Math.floor(b*a.h/e),g=Math.max(c+1,Math.floor((b+1)*a.h/e));for(let e=0;e<d;e++){let h=Math.floor(e*a.w/d),i=Math.max(h+1,Math.floor((e+1)*a.w/d)),j=0;for(let b=c;b<g;b++)for(let c=h;c<i;c++)j+=a.data[b*a.w+c];f[b*d+e]=j/((g-c)*(i-h))}}return{data:f,w:d,h:e}}function d(a,b,c){if(!(b>=0&&c>=0&&b<=a.w-1&&c<=a.h-1))return 0/0;let d=Math.min(a.w-2,0|b),e=Math.min(a.h-2,0|c),f=b-d,g=c-e,h=e*a.w+d,i=a.data;return(i[h]*(1-f)+i[h+1]*f)*(1-g)+(i[h+a.w]*(1-f)+i[h+a.w+1]*f)*g}function e([a,b,c,d]){let f=b[0]-c[0],g=d[0]-c[0],h=a[0]-b[0]+c[0]-d[0],i=b[1]-c[1],j=d[1]-c[1],k=a[1]-b[1]+c[1]-d[1],l=f*j-g*i,m=(h*j-g*k)/l,n=(f*k-h*i)/l,o=b[0]-a[0]+m*b[0],p=d[0]-a[0]+n*d[0],q=b[1]-a[1]+m*b[1],r=d[1]-a[1]+n*d[1];return(b,c)=>{let d=m*b+n*c+1;return[(o*b+p*c+a[0])/d,(q*b+r*c+a[1])/d]}}function f(a,b,c){let f=e(b),h=new Float32Array(64);for(let b=0;b<8;b++)for(let e=0;e<8;e++){let g=0;for(let[h,i]of[[-c,-c],[c,-c],[c,c],[-c,c]]){let c=f((e+.5+h)/8,(b+.5+i)/8);g+=d(a,c[0],c[1])}h[8*b+e]=g/4}return g(h)}function g(a){let b=0,c=0;for(let d=0;d<64;d++){let e=d>>3,f=7&d,g=e+f&1?-1:1;if(f<7){let e=(a[d]-a[d+1])*g;b+=e,c+=Math.abs(e)}if(e<7){let e=(a[d]-a[d+8])*g;b+=e,c+=Math.abs(e)}}return b/(c+1.344)}let h=[[1,1,1,1],[-1,-1,-1,-1],[1,-1,1,-1],[-1,1,-1,1],[2,0,2,0],[-2,0,-2,0],[0,2,0,2],[0,-2,0,-2]];function i(a,b){let c=b=>{let c=f(a,b,.3),d=f(a,b,.42),e=f(a,b,.47);return Number.isNaN(e)?-1:.2*c+.4*d+.4*e},d=b,e=c(d),g=Math.hypot(b[1][0]-b[0][0],b[1][1]-b[0][1])/8;for(let a=.5*g;a>.012*g;a*=.62)for(let b=0;b<6;b++){let b=e,f=a=>{let b=d.map(a),f=c(b);f>e+1e-5&&(e=f,d=b)};for(let[b,c]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]])f(d=>[d[0]+b*a,d[1]+c*a]);for(let b of[1,-1]){f((c,d)=>[c[0]+(1===d||2===d?b:-b)*a,c[1]+(d>1?b:-b)*a]),f((c,d)=>[c[0]+(d>1?b:-b)*a,c[1]+(1===d||2===d?-b:b)*a]);for(let c=0;c<4;c++)for(let[d,e]of[[1,0],[0,1]])f((f,g)=>g===c?[f[0]+b*d*a,f[1]+b*e*a]:f),f((f,g)=>g===c||g===(c+1)%4?[f[0]+b*d*a,f[1]+b*e*a]:f)}if(e-b<1e-4)break}return{corners:d,score:e}}let j=[[1,24,9],[24,48,9],[48,96,9],[96,128,9],[512,13,1]];a.s(["$",0,function(a){let b=new Uint16Array(a),c=0,d=a=>{let d=new Float32Array(a);for(let e=0;e<a;e++)d[e]=function(a){let b=32768&a?-1:1,c=a>>10&31,d=1023&a;return c?b*2**(c-15)*(1+d/1024):6103515625e-14*b*(d/1024)}(b[c++]);return d},e=j.map(([a,b,c])=>({i:a,o:b,w:d(a*b*c),b:d(b)}));if(c!==b.length)throw Error("The square reader file is damaged.");return e},"A",0,e,"B",0,function(a,b,c){let d=new Float32Array(b*c);for(let b=0,c=0;b<d.length;b++,c+=4)d[b]=(.299*a[c]+.587*a[c+1]+.114*a[c+2])/255;return{data:d,w:b,h:c}},"C",0,function(a){let c=a.map((a,b)=>{let c=a.slice();return(b<8||b>55)&&(c[1]=c[7]=0),c}),d=c.map(a=>a.indexOf(Math.max(...a)));for(let a of[6,12]){let b=d.map((b,c)=>b===a?c:-1).filter(a=>a>=0).sort((b,d)=>c[d][a]-c[b][a]);for(let e of b.slice(1))c[e][a]=0,d[e]=c[e].indexOf(Math.max(...c[e]));if(!b.length){let b=0;for(let d=1;d<64;d++)c[d][a]>c[b][a]&&(b=d);c[b][a]>.03&&(d[b]=a)}}let e=a=>{let b=d.flatMap((b,c)=>b===a?[c>>3]:[]);return b.length?b.reduce((a,b)=>a+b,0)/b.length:null},f=-.01>[[1,7,1],[6,12,.5]].reduce((a,[b,c,d])=>{let f=e(b),g=e(c);return null===f||null===g?a:a+(f-g)*d},0),g=d.map(a=>b[a]),h=d.flatMap((b,c)=>a[c][b]<.8?[c]:[]);return f?{squares:g.reverse(),doubt:h.map(a=>63-a).reverse(),flipped:f}:{squares:g,doubt:h,flipped:f}},"d",0,function(a,b){let f=Math.min(1,409.6/Math.max(...b.map((a,c)=>Math.hypot(a[0]-b[(c+1)%4][0],a[1]-b[(c+1)%4][1])))),g=f<1?c(a,Math.max(a.w,a.h)*f):a,h=g.w/a.w,i=e(b.map(([a,b])=>[a*h,b*h])),j=new Float32Array(65536);for(let a=0;a<256;a++)for(let b=0;b<256;b++){let c=0,e=0;for(let f of[.25,.75])for(let h of[.25,.75]){let j=i((b+f)/256,(a+h)/256),k=d(g,j[0],j[1]);k==k&&(c+=k,e++)}j[256*a+b]=e?c/e:.5}return{data:j,w:256,h:256}},"h",0,function(a,b){let c=0,d=0,e=b.data;for(let a of e)c+=a;for(let a of(c/=e.length,e))d+=(a-c)**2;return d=Math.sqrt(d/e.length)+1e-4,Array.from({length:64},(b,f)=>{let g=new Float32Array(1024);for(let a=0;a<32;a++)for(let b=0;b<32;b++)g[32*a+b]=(e[((f>>3)*32+a)*256+(7&f)*32+b]-c)/d;for(let b=0,c=32;b<4;b++,c>>=1)g=function(a,b,c){let d=b+2,e=new Float32Array(d*d),f=new Float32Array(c.o*b*b),g=b>>1,h=new Float32Array(c.o*g*g);for(let g=0;g<c.i;g++){for(let c=0;c<b;c++)e.set(a.subarray((g*b+c)*b,(g*b+c+1)*b),(c+1)*d+1);for(let a=0;a<c.o;a++){let h=(a*c.i+g)*9,i=c.w,j=i[h],k=i[h+1],l=i[h+2],m=i[h+3],n=i[h+4],o=i[h+5],p=i[h+6],q=i[h+7],r=i[h+8];for(let c=0,g=a*b*b;c<b;c++)for(let a=c*d,h=a+b;a<h;a++,g++)f[g]+=j*e[a]+k*e[a+1]+l*e[a+2]+m*e[a+d]+n*e[a+d+1]+o*e[a+d+2]+p*e[a+2*d]+q*e[a+2*d+1]+r*e[a+2*d+2]}}for(let a=0;a<c.o;a++)for(let d=0;d<g;d++)for(let e=0;e<g;e++){let i=a*b*b+2*d*b+2*e;h[(a*g+d)*g+e]=Math.max(0,Math.max(f[i],f[i+1],f[i+b],f[i+b+1])+c.b[a])}return h}(g,c,a[b]);let h=a[4],i=new Float32Array(13),j=-1/0,k=0;for(let a=0;a<13;a++){let b=h.b[a];for(let c=0;c<512;c++)b+=h.w[512*a+c]*g[c];i[a]=b,j=Math.max(j,b)}for(let a=0;a<13;a++)k+=i[a]=Math.exp(i[a]-j);return i.map(a=>a/k)})},"s",0,function(a){var b;let d,f,j,k=c(a,176),l=c(a,720),m=l.w/k.w,n={corners:(d=.8*Math.min((b=l).w,b.h),f=(b.w-d)/2,[[f,j=(b.h-d)/2],[f+d,j],[f+d,j+d],[f,j+d]]),score:-1};for(let a of[[0],[-4,4,-8,8,-13,13,-19,19]]){for(let b of function(a,b){let c=[],d=new Float32Array(64),e=a.data,f=a.w*a.h;for(let h of b){let b=h*Math.PI/180,i=Math.cos(b),j=Math.sin(b),k=Math.abs(i)+Math.abs(j);for(let h=4.5;8*h*k<=Math.min(a.w,a.h)+1;h*=1.035){let l=4*h*k,m=new Int32Array(64),n=new Int32Array(64),o=Math.max(1,Math.round(h/7));for(let b=0;b<64;b++){let c=c=>{let d=((7&b)-3.5+c)*h,e=((b>>3)-3.5+c)*h;return Math.round(d*i-e*j)+a.w*Math.round(d*j+e*i)};m[b]=c(-.34),n[b]=c(.34)}for(let i=Math.ceil(l-.5);i<=a.h-l;i+=o)for(let j=Math.ceil(l-.5);j<=a.w-l;j+=o){let k=i*a.w+j;for(let a=0;a<64;a++){let b=k+m[a],c=k+n[a];d[a]=b>=0&&c>=0&&b<f&&c<f?e[b]+e[c]:0}let l=g(d);l>.45&&c.push({x:j,y:i,s:h,a:b,q:l})}}}c.sort((a,b)=>b.q-a.q);let h=[];for(let a of c){if(h.length>=7)break;h.every(b=>Math.hypot(b.x-a.x,b.y-a.y)>a.s||Math.abs(b.s/a.s-1)>.1)&&h.push(a)}return h.map(({x:a,y:b,s:c,a:d})=>{let e=4*Math.cos(d)*c,f=4*Math.sin(d)*c;return[[a-e+f,b-f-e],[a+e+f,b+f-e],[a+e-f,b+f+e],[a-e-f,b-f+e]]})}(k,a)){let a=i(l,b.map(([a,b])=>[(a+.5)*m-.5,(b+.5)*m-.5]));a.score>n.score&&(n=a)}for(let a=0;n.score>.4&&n.score<.985&&a<4;a++){let a=e(n.corners),b=n;for(let[b,c,d,e]of n.score<.93?[...h,[1,0,1,0],[-1,0,-1,0],[0,1,0,1],[0,-1,0,-1],[-1,0,0,0],[0,-1,0,0],[0,0,1,0],[0,0,0,1],[-1,-1,1,1],[1,1,-1,-1]]:h){let f=i(l,[a(b/8,c/8),a(1+d/8,c/8),a(1+d/8,1+e/8),a(b/8,1+e/8)]);f.score>n.score&&(n=f)}if(n===b)break}if(n.score>.93)break}let o=a.w/l.w;return{score:n.score,corners:n.corners.map(([a,b])=>[a*o,b*o])}}])},40447,2389,a=>{var b=a.i(43476);let c=[[/^You resigned after (\d+) moves?\.$/,"انسحبت بعد $1 نقلة."],[/^Checkmate after (\d+) moves? against (\w+)\.$/,"كش مات بعد $1 نقلة ضد @2."],[/^By stalemate, after (\d+) moves? against (\w+)\.$/,"بالجمود، بعد $1 نقلة ضد @2."],[/^By repetition, after (\d+) moves? against (\w+)\.$/,"بالتكرار، بعد $1 نقلة ضد @2."],[/^By the fifty-move rule, after (\d+) moves? against (\w+)\.$/,"بقاعدة الخمسين نقلة، بعد $1 نقلة ضد @2."],[/^Not enough pieces to mate, after (\d+) moves? against (\w+)\.$/,"القطع لا تكفي للمات، بعد $1 نقلة ضد @2."],[/^Engine, (\w+)$/,"المحرك، @1"],[/^Your move, (.+)$/,"نقلتك ⁦$1⁩"],[/^Latest games of (.+)$/,"آخر ألعاب $1"],[/^Report on (.+)$/,"تقرير عن $1"],[/^Opening theory: (.+)$/,"نقلة افتتاح معروفة: ⁦$1⁩"],[/^Your finest move: (.+)$/,"أجمل نقلاتك: ⁦$1⁩"],[/^Where it slipped: (.+)$/,"هنا انقلبت اللعبة: ⁦$1⁩"],[/^None of these games were played by (.+)\.$/,"لم يلعب $1 أياً من هذه الألعاب."]],d=new Map(`
Review|مراجعة
Play|العب
Scan|صورة
Board|الرقعة
Scout|الخصم
Settings|الإعدادات
Language|اللغة
Board look|شكل الرقعة
Red|أحمر
Ink|أسود
Paper|ورقي
Motion|الحركة
Full|كاملة
Calm|هادئة
Sound and vibration|الصوت والاهتزاز
Letters and numbers on the board|حروف وأرقام على الرقعة
Move explanations are still in English.|شرح النقلات ما زال بالإنكليزية.
Your choices stay in this browser.|اختياراتك تبقى محفوظة في هذا المتصفح.
This game is no longer saved in this browser.|هذه اللعبة لم تعد محفوظة في هذا المتصفح.
This game could not be opened.|تعذّر فتح هذه اللعبة.
Skip to content|انتقل إلى المحتوى
Checkmate, home|Checkmate، الرئيسية
Install|تثبيت
Sound|الصوت
Your review is still running, #%|المراجعة ما زالت تعمل، #%
Back to your picture|العودة إلى صورتك
Back to your review|العودة إلى المراجعة
Nothing to review|لا يوجد ما نراجعه
Bring in a game|أضف لعبة
That position could not be read, so this is the starting position.|تعذّرت قراءة الوضعية، فهذه وضعية البداية.
Set up a position|رتّب وضعية
Choose a piece, then tap the squares it belongs on. Tap again to clear a square.|اختر قطعة ثم المس مربعاتها. المس مرة ثانية لتفريغ المربع.
Use this position|استخدم هذه الوضعية
Clear|إفراغ
Start position|وضعية البداية
Turn|اقلب
Cancel|إلغاء
Analysis board|رقعة التحليل
Checkmate. Black won|كش مات. فاز الأسود
Checkmate. White won|كش مات. فاز الأبيض
Black|الأسود
White|الأبيض
Draw|تعادل
White to move|النقلة للأبيض
Black to move|النقلة للأسود
Engine lines|خطوط المحرك
The engine is off.|المحرك متوقف.
The game is over in this position.|اللعبة منتهية في هذه الوضعية.
Thinking…|يفكّر…
Engine|المحرك
Loose pieces|قطع بلا حماية
Control|السيطرة
Previous move|النقلة السابقة
Next move|النقلة التالية
Review these moves|راجع هذه النقلات
Set up|رتّب
Start again|ابدأ من جديد
Play from here|العب من هنا
This browser blocked copying.|المتصفح منع النسخ.
Copied|تم النسخ
Copy FEN|انسخ FEN
The film of the game|فيلم اللعبة
Film of the game|فيلم اللعبة
Unfinished|لم تكتمل
accuracy|الدقة
Watch again|شاهد مرة ثانية
Back to the review|العودة إلى المراجعة
Pause|إيقاف مؤقت
Next moment|اللحظة التالية
Close the film|أغلق الفيلم
You win|فزت
You lost|خسرت
A draw|تعادل
Your accuracy|دقتك
Review this game|راجع هذه اللعبة
Play again|العب مرة ثانية
See the final position|شاهد الوضعية الأخيرة
Something went wrong. Try again.|حدث خطأ. حاول مرة ثانية.
chess.com does not let other sites open a game link. Use the chess.com tab with a username, or copy the PGN from the Share button there.|لا يسمح chess.com للمواقع الأخرى بفتح رابط لعبة. استخدم تبويب chess.com مع اسم المستخدم، أو انسخ PGN من زر المشاركة هناك.
That file is over 8 MB. Split it into smaller files.|الملف أكبر من 8 ميغابايت. قسّمه إلى ملفات أصغر.
Every move,|لكل نقلة
rated.|تقييم.
Bring a game. Find the brilliant move you missed, and the one you played.|أضف لعبة، واكتشف النقلة العبقرية التي فاتتك والتي لعبتها.
Continue|أكمل
against|ضد
Where is your game?|أين لعبتك؟
Paste|لصق
Game or position|لعبة أو وضعية
PGN, FEN or a Lichess link|PGN أو FEN أو رابط Lichess
Reading…|يقرأ…
Find games|ابحث عن الألعاب
Open file|افتح ملفاً
Photo|صورة
Your games|ألعابك
No game at hand? Start with a legend|لا توجد لديك لعبة؟ ابدأ بأسطورة
Free, with no account and no ads. The engine is Stockfish 19 lite, under the GPL. Opening names come from the Lichess opening table. Checkmate is not connected to chess.com or Lichess.|مجاني، بلا حساب وبلا إعلانات. المحرك هو Stockfish 19 lite برخصة GPL. أسماء الافتتاحيات من جدول Lichess. لا علاقة لـ Checkmate بـ chess.com أو Lichess.
Pawn|بيدق
Knight|حصان
Bishop|فيل
Rook|قلعة
Queen|وزير
King|ملك
Play the engine|العب ضد المحرك
Then review the game with one tap.|ثم راجع اللعبة بلمسة واحدة.
Strength|القوة
Your side|لونك
Either|أي لون
Rate my moves as I play|قيّم نقلاتي أثناء اللعب
The game starts from the position on your board.|تبدأ اللعبة من الوضعية التي على رقعتك.
Start|ابدأ
You resigned|انسحبت
Checkmate. The engine won|كش مات. فاز المحرك
Checkmate. You won|كش مات. فزت
Draw by stalemate|تعادل بالجمود
Draw by repetition|تعادل بالتكرار
Draw, not enough pieces to mate|تعادل، القطع لا تكفي للمات
Draw by the fifty-move rule|تعادل بقاعدة الخمسين نقلة
You are in check|ملكك مهدد بكش
Your move|دورك
The engine is thinking…|المحرك يفكّر…
You|أنت
Try again|حاول مرة ثانية
Each move you play is rated here.|كل نقلة تلعبها تُقيَّم هنا.
Hint|تلميح
Take back|تراجع
Resign|انسحب
New game|لعبة جديدة
You give up a piece, and it works.|تضحّي بقطعة، وتنجح.
The only good move, and you found it.|النقلة الجيدة الوحيدة، ووجدتها.
The engine would play the same.|المحرك يلعبها نفسها.
As good as the best, or a hair away.|بقوة الأفضل أو قريبة جداً منه.
Solid. There was a little more.|متينة، وكان هناك أفضل قليلاً.
A known opening move.|نقلة افتتاح معروفة.
Nothing else would do.|لا توجد نقلة غيرها.
Not the best, but it sets a trap.|ليست الأفضل، لكنها تنصب فخاً.
A small slip.|هفوة صغيرة.
This one costs you.|هذه تكلّفك.
The win was there, and it got away.|كان الفوز بيدك وضاع.
The game may turn on this move.|قد تنقلب اللعبة بهذه النقلة.
Twelve ways a move can land|اثنا عشر تقييماً لنقلتك
The review stopped|توقفت المراجعة
Back to start|العودة إلى البداية
Starting the engine…|تشغيل المحرك…
Position # of #|الوضعية # من #
The engine runs on this device. Your game is not uploaded.|المحرك يعمل على جهازك، ولعبتك لا تُرفع.
Checking your move…|نفحص نقلتك…
Find the better move|جد النقلة الأفضل
Found it|وجدتها
Not that one|ليست هذه
The better move|النقلة الأفضل
The marked piece makes the move.|القطعة المعلَّمة هي التي تتحرك.
Play a better move on the board.|العب نقلة أفضل على الرقعة.
Show it|أظهرها
Next mistake|الخطأ التالي
Back to the game|العودة إلى اللعبة
From the position before the move…|من الوضعية قبل النقلة…
Best was|الأفضل كانت
Play the best line|العب أفضل خط
Retry|أعد المحاولة
Explore|استكشف
The starting position. Step forward to begin.|وضعية البداية. تقدّم خطوة لتبدأ.
Report|التقرير
Moves|النقلات
Turn the board|اقلب الرقعة
Turn the board (F)|اقلب الرقعة (F)
Share this game|شارك هذه اللعبة
Share|مشاركة
Walk through the game|تصفّح اللعبة
Watch the film|شاهد الفيلم
Retry the mistakes (#)|أعد محاولة الأخطاء (#)
Reviewed on this device. Strength:|تمت المراجعة على جهازك. القوة:
Review strength|قوة المراجعة
Quick|سريعة
quick|سريعة
Standard|عادية
standard|عادية
Deep|عميقة
deep|عميقة
Review again|راجع مرة ثانية
First position|الوضعية الأولى
Next key moment|اللحظة التالية
Last position|الوضعية الأخيرة
Your picture stays here|صورتك تبقى هنا
Read on this device|تُقرأ على جهازك
Checkmate finds the board in your browser. The picture is not uploaded.|يجد Checkmate الرقعة داخل متصفحك. الصورة لا تُرفع.
Kept in this browser|محفوظة في هذا المتصفح
It stays, so that you can come back to it. Checkmate sends it nowhere.|تبقى حتى تعود إليها. لا يرسلها Checkmate إلى أي مكان.
Gone when you say so|تُحذف متى أردت
Press Remove and it is deleted from this browser.|اضغط \xabإزالة\xbb فتُحذف من هذا المتصفح.
Open the camera|افتح الكاميرا
Choose a picture|اختر صورة
Not now|ليس الآن
Take a photo|التقط صورة
Picture to position|من صورة إلى وضعية
Show a board. Get it back ready to analyse.|صوّر رقعة، وخذها جاهزة للتحليل.
Works with screenshots, book diagrams and photos of a screen, even at an angle. It cannot read wooden pieces on a table yet.|يعمل مع لقطات الشاشة ورسوم الكتب وصور الشاشات، حتى المائلة. لا يقرأ القطع الخشبية على الطاولة بعد.
Read on this device. Your picture is not uploaded.|تُقرأ على جهازك. صورتك لا تُرفع.
The example did not load.|لم يُحمَّل المثال.
Try this one|جرّب هذه
Reading the pieces…|نقرأ القطع…
Looking for the board…|نبحث عن الرقعة…
Grid off? Drag a corner.|الشبكة غير مضبوطة؟ اسحب زاوية.
The board was hard to find. Drag the four corners onto it.|صعب إيجاد الرقعة. اسحب الزوايا الأربع إليها.
Another picture|صورة أخرى
Remove|إزالة
Check the marked square|تحقق من المربع المعلَّم
Check the # marked squares|تحقق من المربعات المعلَّمة (#)
Here is your position|هذه وضعيتك
Analyse|حلّل
Wrong way round|الاتجاه معكوس
Know who you are facing|اعرف خصمك
Bring the games of any player. See what they open with, where they lose and what to aim for.|أحضر ألعاب أي لاعب، وشاهد بماذا يفتتح وأين يخسر وماذا تستهدف.
Site|الموقع
Username|اسم المستخدم
Reading games…|نقرأ الألعاب…
Open a PGN file|افتح ملف PGN
That file holds a position, not games.|هذا الملف فيه وضعية وليس ألعاباً.
That is a small sample, so read this as a hint, not a pattern.|العينة صغيرة، فخذها تلميحاً لا قاعدة.
By colour|حسب اللون
First move as White|النقلة الأولى بالأبيض
Openings|الافتتاحيات
Games|الألعاب
The picture could not be drawn in this browser.|تعذّر رسم الصورة في هذا المتصفح.
Drawing the poster…|نرسم الملصق…
Send the poster|أرسل الملصق
Save the poster|احفظ الملصق
Link copied|تم نسخ الرابط
Copy a link to this game|انسخ رابط اللعبة
Copy the PGN|انسخ PGN
The link holds the game itself. Whoever opens it can review it, with no account.|الرابط يحمل اللعبة نفسها، ومن يفتحه يراجعها بلا حساب.
Close|إغلاق
Side to move|صاحب النقلة
A second look at the sharpest moves…|نظرة ثانية على أدق النقلات…
Which castling is still allowed?|أي تبييت ما زال مسموحاً؟
The squares alone cannot show it. A king or rook may have moved and come back.|شكل الرقعة وحده لا يبيّن ذلك. ربما تحرك الملك أو القلعة ثم عاد.
White, short side|الأبيض، التبييت القصير
White, long side|الأبيض، التبييت الطويل
Black, short side|الأسود، التبييت القصير
Black, long side|الأسود، التبييت الطويل
Eraser|ممحاة
White pieces|القطع البيضاء
Black pieces|القطع السوداء
Paste a game or a position first.|الصق لعبة أو وضعية أولاً.
No moves were found in that text.|لم نجد نقلات في هذا النص.
Type a username first.|اكتب اسم المستخدم أولاً.
The site could not be reached. Check your connection, or paste the game instead.|تعذّر الوصول إلى الموقع. تحقق من اتصالك أو الصق اللعبة.
No player or game was found under that name.|لم نجد لاعباً أو لعبة بهذا الاسم.
The site is asking for a pause. Wait a minute and try again.|الموقع يطلب الانتظار. انتظر دقيقة ثم حاول.
That player has no standard games to show yet.|لا توجد لهذا اللاعب ألعاب عادية بعد.
A pawn cannot stand on the first or last rank.|لا يقف البيدق في الصف الأول أو الأخير.
One side has more than eight pawns.|أحد الطرفين لديه أكثر من ثمانية بيادق.
Checkmate.|كش مات.
#% accuracy|الدقة #%
# moves|# نقلة
# games|# لعبة
# games, # could not be read|# لعبة، و# لم نستطع قراءتها
A queen given away for mate two moves later.|تضحية بالوزير من أجل مات بعد نقلتين.
Both rooks, a bishop and the queen, all given up.|القلعتان وفيل والوزير، كلها تضحيات.
A queen sacrifice that opens the king from the inside.|تضحية بالوزير تفتح الملك من الداخل.
One bishop on h7, then the other on g7.|فيل على h7، ثم الآخر على g7.
A queen, a double check, and it is over.|وزير، ثم كش مزدوج، وتنتهي اللعبة.
Thirteen years old, and he leaves his queen hanging.|عمره ثلاث عشرة سنة، ويترك وزيره للأخذ.`.trim().split("\n").map(a=>a.split("|"))),e="en",f={نقلة:["نقلة واحدة","نقلتين","نقلات"],لعبة:["لعبة واحدة","لعبتان","ألعاب"]},g=a=>a.replace(/(\d+) (نقلة|لعبة)/g,(a,b,c)=>{let[d,e,g]=f[c],h=b%100;return"1"===b?d:"2"===b?e:h>=3&&h<=10?`${b} ${g}`:a});function h(a){if("en"===e||!/[a-z]/i.test(a))return a;let b=a.trim(),f=d.get(b);if(f)return a.replace(b,()=>f);let h=b.match(/\d+(\.\d+)?/g),i=h&&d.get(b.replace(/\d+(\.\d+)?/g,"#"));if(i){let a=0;return g(i.replace(/#/g,()=>h[a++]))}for(let[a,e]of c){let c=b.match(a);if(c)return g(e.replace(/[$@](\d)/g,(a,b)=>"@"===a[0]?d.get(c[b])??c[b]:c[b]))}return a}let i=["title","aria-label","placeholder","alt","label"];function j(a){if("en"===e||!a)return a;let b={...a},c=b.children;for(let a of i)"string"==typeof b[a]&&(b[a]=h(b[a]));if("string"==typeof c)b.children=h(c);else if(Array.isArray(c)){let a=[...c];for(let b=0;b<a.length;b++){let c=b,d="";for(;c<a.length&&["string","number"].includes(typeof a[c]);)d+=a[c++];if(c===b)continue;let e=h(d);if(e!==d)for(let d=b;d<c;d++)a[d]=d===b?e:null;else for(let d=b;d<c;d++)"string"==typeof a[d]&&(a[d]=h(a[d]));b=c}b.children=a}return b}a.s(["Z",0,h,"_",0,a=>{e=a},"j",0,j,"u",0,()=>"ar"===e],2389);let k=b.Fragment;a.s(["j",0,(a,c,d)=>(Array.isArray(c.children)?b.jsxs:b.jsx)(a,j(c),d),"s",0,(a,c,d)=>b.jsx(a,j(c),d),"y",0,k],40447)}]);})()