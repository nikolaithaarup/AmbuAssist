using Toybox.Test;

// Golden matrices computed using an independent QR encoder, byte mode, V5-L, mask 0.
(:test)
function qrReferenceTest(logger) {
    var vectors=[
        ["AAW2:123456abcdef:s44we8:3c:2:1:1:0a,3cV",677,8261],
        ["AAW1:123456abcdef:s44we8:0:0:1:1:",687,63318],
        ["AAW2:123456abcdef:s44we8:2s0:3c:c:c:2s0V,2s0V,2s0V,2s0V,2s0V,2s0V,2s0V,2s0V,2s0V,2s0V",661,59609]
    ];
    for(var i=0;i<vectors.size();i++){
        var v=vectors[i];var qr=new AmbuQr();
        if(!qr.encode(v[0])){return false;}
        var a=1;var b=0;
        for(var y=0;y<37;y++){for(var x=0;x<37;x++){a=(a+qr.get(x,y))%65521;b=(b+a)%65521;}}
        if(a!=v[1] || b!=v[2]){logger.debug("QR matrix mismatch");return false;}
    }
    return true;
}
