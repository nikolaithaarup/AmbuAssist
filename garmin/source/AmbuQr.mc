// Fixed QR Model 2, version 5-L, byte mode, mask 0. ASCII AAW payloads only.
// Single RS block: 108 data + 26 parity codewords. No network or newer ScanCode API.
using Toybox.Graphics;

class AmbuQr {
    var size=37;
    var cells;
    var data;
    var used=0;
    var phase=0;
    var parityIndex=0;
    var ecc;
    var ex;
    var lg;
    var gen;
    var matrixIndex=0;
    var matrixRight=36;
    var matrixUp=true;
    var bitmap=null;
    var bitmapRef=null;
    var pixelScale=0;
    var renderRow=0;
    function initialize() {
        cells=new [1369]; data=new [108];
        for(var i=0;i<1369;i++){cells[i]=-1;}
        for(var i=0;i<108;i++){data[i]=0;}
    }
    function put(x,y,v){if(x>=0 && y>=0 && x<size && y<size){cells[y*size+x]=v;}}
    function get(x,y){return cells[y*size+x];}
    function bit(v,i){return (v>>i)&1;}
    function bits(v,n){
        for(var i=n-1;i>=0;i--){
            if(bit(v,i)==1){data[used/8]=data[used/8]|(1<<(7-used%8));}
            used++;
        }
    }
    // Precomputed GF(256) tables and generator remove thousands of bit loops.
    function initParity(){
        ex=[1,2,4,8,16,32,64,128,29,58,116,232,205,135,19,38,76,152,45,90,180,117,234,201,143,3,6,12,24,48,96,192,157,39,78,156,37,74,148,53,106,212,181,119,238,193,159,35,70,140,5,10,20,40,80,160,93,186,105,210,185,111,222,161,95,190,97,194,153,47,94,188,101,202,137,15,30,60,120,240,253,231,211,187,107,214,177,127,254,225,223,163,91,182,113,226,217,175,67,134,17,34,68,136,13,26,52,104,208,189,103,206,129,31,62,124,248,237,199,147,59,118,236,197,151,51,102,204,133,23,46,92,184,109,218,169,79,158,33,66,132,21,42,84,168,77,154,41,82,164,85,170,73,146,57,114,228,213,183,115,230,209,191,99,198,145,63,126,252,229,215,179,123,246,241,255,227,219,171,75,150,49,98,196,149,55,110,220,165,87,174,65,130,25,50,100,200,141,7,14,28,56,112,224,221,167,83,166,81,162,89,178,121,242,249,239,195,155,43,86,172,69,138,9,18,36,72,144,61,122,244,245,247,243,251,235,203,139,11,22,44,88,176,125,250,233,207,131,27,54,108,216,173,71,142];
        lg=[0,0,1,25,2,50,26,198,3,223,51,238,27,104,199,75,4,100,224,14,52,141,239,129,28,193,105,248,200,8,76,113,5,138,101,47,225,36,15,33,53,147,142,218,240,18,130,69,29,181,194,125,106,39,249,185,201,154,9,120,77,228,114,166,6,191,139,98,102,221,48,253,226,152,37,179,16,145,34,136,54,208,148,206,143,150,219,189,241,210,19,92,131,56,70,64,30,66,182,163,195,72,126,110,107,58,40,84,250,133,186,61,202,94,155,159,10,21,121,43,78,212,229,172,115,243,167,87,7,112,192,247,140,128,99,13,103,74,222,237,49,197,254,24,227,165,153,119,38,184,180,124,17,68,146,217,35,32,137,46,55,63,209,91,149,188,207,205,144,135,151,178,220,252,190,97,242,86,211,171,20,42,93,158,132,60,57,83,71,109,65,162,31,45,67,216,183,123,164,118,196,23,73,236,127,12,111,246,108,161,59,82,41,157,85,170,251,96,134,177,187,204,62,90,203,89,95,176,156,169,160,81,11,245,22,235,122,117,44,215,79,174,213,233,230,231,173,232,116,214,244,234,168,80,88,175];
        gen=[173,125,158,2,103,182,118,17,145,201,111,28,165,53,161,21,245,142,13,102,48,227,153,145,218,70];
        ecc=new [26];
        for(var i=0;i<26;i++){ecc[i]=0;}
    }
    function parityStep(){
        var limit=parityIndex+4;
        if(limit>108){limit=108;}
        while(parityIndex<limit){
            var factor=data[parityIndex]^ecc[0];
            var lf=lg[factor];
            for(var j=0;j<26;j++){
                var next=j<25?ecc[j+1]:0;
                ecc[j]=factor==0?next:next^ex[(gen[j]+lf)%255];
            }
            parityIndex++;
        }
    }
    function abs(n){return n<0?-n:n;}
    function max(a,b){return a>b?a:b;}
    function finder(x,y){
        for(var dy=-4;dy<=4;dy++){for(var dx=-4;dx<=4;dx++){
            var d=max(abs(dx),abs(dy));
            put(x+dx,y+dy,(d!=2 && d!=4)?1:0);
        }}
    }
    function patterns(){
        for(var i=0;i<size;i++){put(6,i,1-i%2);put(i,6,1-i%2);}
        finder(3,3);finder(size-4,3);finder(3,size-4);
        for(var dy=-2;dy<=2;dy++){for(var dx=-2;dx<=2;dx++){put(30+dx,30+dy,max(abs(dx),abs(dy))==1?0:1);}}
        var f=0x77c4; // L, mask 0, BCH and XOR mask
        for(var i=0;i<=5;i++){put(8,i,bit(f,i));}
        put(8,7,bit(f,6));put(8,8,bit(f,7));put(7,8,bit(f,8));
        for(var i=9;i<15;i++){put(14-i,8,bit(f,i));}
        for(var i=0;i<8;i++){put(size-1-i,8,bit(f,i));}
        for(var i=8;i<15;i++){put(8,size-15+i,bit(f,i));}
        put(8,size-8,1);
    }
    // Production code must yield between calls to step().
    function begin(value){
        var chars=value.toCharArray();
        if(chars.size()>106){return false;}
        bits(4,4);bits(chars.size(),8);
        for(var i=0;i<chars.size();i++){var ch=chars[i].toNumber();if(ch>127){return false;}bits(ch,8);}
        bits(0,4);
        while(used%8!=0){bits(0,1);}
        var pad=0;
        while(used<864){bits(pad%2==0?236:17,8);pad++;}
        phase=1;
        return true;
    }
    function step(){
        if(phase==1){initParity();phase=2;return false;}
        if(phase==2){
            parityStep();
            if(parityIndex>=108){ex=null;lg=null;gen=null;phase=3;}
            return false;
        }
        if(phase==3){patterns();phase=4;return false;}
        if(phase==4){
            if(matrixRight==6){matrixRight=5;}
            for(var vert=0;vert<size;vert++){
                var y=matrixUp?size-1-vert:vert;
                for(var j=0;j<2;j++){
                    var x=matrixRight-j;
                    var pos=y*size+x;
                    if(cells[pos]==-1){
                        var b=0;
                        if(matrixIndex<1072){
                            var k=matrixIndex/8;
                            var v=k<108?data[k]:ecc[k-108];
                            b=(v>>(7-matrixIndex%8))&1;
                        }
                        if((x+y)%2==0){b=1-b;}
                        cells[pos]=b;matrixIndex++;
                    }
                }
            }
            matrixUp=!matrixUp;matrixRight-=2;
            if(matrixRight<1){phase=5;}
            return phase==5;
        }
        return phase==5;
    }
    // Synchronous helper for reference tests only; never called by UI.
    function encode(value){
        if(!begin(value)){return false;}
        while(!step()){}
        return true;
    }
    function startRender(w,h){
        var side=w<h?w:h;
        pixelScale=(side*69/100)/(size+8);
        if(pixelScale<1){return false;}
        var extent=(size+8)*pixelScale;
        var options={:width=>extent,:height=>extent,:palette=>[Graphics.COLOR_WHITE,Graphics.COLOR_BLACK]};
        if(Graphics has :createBufferedBitmap){
            bitmapRef=Graphics.createBufferedBitmap(options);
            bitmap=bitmapRef.get() as Graphics.BufferedBitmap;
        }else{
            bitmap=new Graphics.BufferedBitmap(options);
        }
        var dc=bitmap.getDc();
        dc.setColor(Graphics.COLOR_WHITE,Graphics.COLOR_WHITE);dc.clear();
        return true;
    }
    function renderStep(){
        var dc=bitmap.getDc();
        dc.setColor(Graphics.COLOR_BLACK,Graphics.COLOR_BLACK);
        var limit=renderRow+3;
        if(limit>size){limit=size;}
        while(renderRow<limit){
            var x=0;
            while(x<size){
                if(cells[renderRow*size+x]!=1){x++;continue;}
                var start=x;
                while(x<size && cells[renderRow*size+x]==1){x++;}
                dc.fillRectangle((start+4)*pixelScale,(renderRow+4)*pixelScale,(x-start)*pixelScale,pixelScale);
            }
            renderRow++;
        }
        return renderRow>=size;
    }
    function draw(dc){
        if(bitmap==null || renderRow<size){return false;}
        var extent=(size+8)*pixelScale;
        dc.drawBitmap((dc.getWidth()-extent)/2,(dc.getHeight()-extent)/2,bitmap);
        return true;
    }
}
