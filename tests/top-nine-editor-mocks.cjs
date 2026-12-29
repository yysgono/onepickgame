// Dependencies of the editor outside the registration and navigation flows.
const noop=()=>null;
module.exports={
 '../utils/topNineSourceMedia':require('../src/utils/topNineSourceMedia'),
 './catalog/TemplateDirectory':{useDirectory:()=>({templates:[]}),Highlights:noop,TemplateDirectory:noop},
 './catalog/labels.json':require('../src/components/catalog/labels.json'),
 './collageLayoutCore.js':require('../src/components/topNine/collageLayoutCore.js'),
 './GameSearchTerms':{__esModule:true,default:noop,useTypedSearch:()=>noop},
 './HomeGuide':{HomeGuide:noop},
 '../utils/gameMetrics':{startMetric:noop,finishMetric:noop,countAction:noop},
 './topNine/boardImage':require('../src/components/topNine/boardImage'),
 './topNine/reconcileSourceCandidates':require('../src/components/topNine/reconcileSourceCandidates'),
 './topNine/CategoryNav':noop,
 './topNine/categoryGroups':require('../src/components/topNine/categoryGroups'),
 '../hooks/useTopNineLiveSearch':()=>({rows:[],term:''}),
 './topNine/searchCopy.json':require('../src/components/topNine/searchCopy.json'),
 './templates/TemplateDiscovery':noop,'./templates/SourceWorldcupCards':noop,
 './recommendations/ResultRecommendations':noop,'./ContentDiscoveryLinks':{RecentTopNineLinks:noop},
 '../utils/guestContentUpload':{guestPhotoAllowed:()=>true,guestUploadCopy:()=>({})},
 './sharing/SocialShareButtons':noop,'./topNine/ImageDownload':{__esModule:true,default:noop,needsImageSavePreview:()=>false},
 './CandidateImageHover':{CandidateImageHover:noop,useCandidateImageHover:()=>({hide:noop})},
 '../utils/worldcupCandidateMedia':require('../src/utils/worldcupCandidateMedia'),
 '../../utils/worldcupCandidateMedia':require('../src/utils/worldcupCandidateMedia'),
 '../utils/originalStorageImageUrl':require('../src/utils/originalStorageImageUrl'),
 './topNine/CandidateCaption':noop,'./topNine/useTemplateListing':()=>({templates:[]}),
 './topNine/templateListing':require('../src/components/topNine/templateListing'),
 './viewTracking':{recordBoardView:async()=>{}},'../styles/presetCardSizes.css':{}
};
