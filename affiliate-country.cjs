// Vercel supplies the country of the incoming visitor, not the page language.
function countryFromRequest(req){
 const value=req.headers?.['x-vercel-ip-country'];
 return typeof value==='string'&&/^[A-Z]{2}$/.test(value)?value:null;
}

// Never personalize a shared page or change its cache policy for an ad.
function affiliateMarket(req,res){
 if(process.env.VERCEL!=='1'||req.method!=='GET'||res.statusCode!==200)return null;
 if(!/^(?:private,\s*)?no-store$/i.test(String(res.getHeader('Cache-Control')||'').trim())||
    res.getHeader('CDN-Cache-Control')||res.getHeader('Vercel-CDN-Cache-Control'))return null;
 const country=countryFromRequest(req);
 return country ? (country==='KR'?'kr':'intl') : null;
}

function visitorCountry(req,res){
 const country=countryFromRequest(req);
 res.setHeader('Cache-Control','private, no-store');
 // Keep downstream caches private. Only Vercel may reuse valid country codes.
 if (country) res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=1800');
 res.setHeader('Vary','x-vercel-ip-country');
 res.setHeader('X-Robots-Tag','noindex');
 return res.json({country});
}
module.exports={visitorCountry,affiliateMarket};
