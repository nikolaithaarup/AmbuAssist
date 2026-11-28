// Fixed QR Model 2, version 5-L, byte mode, mask 0. ASCII AAW payloads only.
// Single RS block: 108 data + 26 parity codewords. No network or newer ScanCode API.
using Toybox.Graphics;

class AmbuQr {
    var size=37;
    var cells;
    var data;
    var used=0;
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
    function mul(x,y){
        var z=0;
        for(var i=7;i>=0;i--){
            z=(z<<1)^(((z>>7)&1)*0x11d);
            z=z^(((y>>i)&1)*x);
        }
        return z;
    }
    function parity(){
        var d=new [26]; var r=new [26];
        for(var i=0;i<26;i++){d[i]=0;r[i]=0;}
        d[25]=1;var root=1;
        for(var i=0;i<26;i++){
            for(var j=0;j<26;j++){
                d[j]=mul(d[j],root);
                if(j<25){d[j]=d[j]^d[j+1];}
            }
            root=mul(root,2);
        }
        for(var i=0;i<108;i++){
            var factor=data[i]^r[0];
            for(var j=0;j<25;j++){r[j]=r[j+1];}
            r[25]=0;
            for(var j=0;j<26;j++){r[j]=r[j]^mul(d[j],factor);}
        }
        return r;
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
    function encode(value){
        var chars=value.toCharArray();
        if(chars.size()>106){return false;}
        bits(4,4);bits(chars.size(),8);
        for(var i=0;i<chars.size();i++){var ch=chars[i].toNumber();if(ch>127){return false;}bits(ch,8);}
        bits(0,4);
        while(used%8!=0){bits(0,1);}
        var pad=0;
        while(used<864){bits(pad%2==0?236:17,8);pad++;}
        var ecc=parity();patterns();
        var idx=0;var right=size-1;var up=true;
        while(right>=1){
            if(right==6){right=5;}
            for(var vert=0;vert<size;vert++){
                var y=up?size-1-vert:vert;
                for(var j=0;j<2;j++){
                    var x=right-j;
                    if(get(x,y)==-1){
                        var b=0;
                        if(idx<1072){var k=idx/8;var v=k<108?data[k]:ecc[k-108];b=bit(v,7-idx%8);}
                        if((x+y)%2==0){b=1-b;}
                        put(x,y,b);idx++;
                    }
                }
            }
            up=!up;right-=2;
        }
        return true;
    }
    function draw(dc){
        var w=dc.getWidth();var h=dc.getHeight();
        var side=w<h?w:h;
        // Keep all four quiet-zone corners inside the circular display.
        var scale=(side*69/100)/(size+8);
        if(scale<1){return false;}
        var extent=(size+8)*scale;
        var ox=(w-extent)/2;var oy=(h-extent)/2;
        dc.setColor(Graphics.COLOR_WHITE,Graphics.COLOR_WHITE);dc.fillRectangle(ox,oy,extent,extent);
        dc.setColor(Graphics.COLOR_BLACK,Graphics.COLOR_BLACK);
        for(var y=0;y<size;y++){for(var x=0;x<size;x++){if(get(x,y)==1){dc.fillRectangle(ox+(x+4)*scale,oy+(y+4)*scale,scale,scale);}}}
        return true;
    }
}
