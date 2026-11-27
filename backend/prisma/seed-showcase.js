require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { randomBytes } = require('node:crypto');
const cloud = require('cloudinary').v2;
const db = new PrismaClient();
cloud.config({cloud_name:process.env.CLOUDINARY_CLOUD_NAME,api_key:process.env.CLOUDINARY_API_KEY,api_secret:process.env.CLOUDINARY_API_SECRET,secure:true});
const samples = [
 ['Mathematics','Why does the derivative give the slope of a curve?','For y = x², why is the slope at x = 3 equal to 6? I understand slopes of straight lines but not a slope at one point.','The derivative is the limit of slopes between nearby points. For x², [(x+h)² − x²]/h = 2x+h. As h approaches zero, this becomes 2x. At x=3 the tangent slope is 6.','A tangent line there is y−9 = 6(x−3). It touches the curve at (3,9) and approximates it near that point.','y = x²','At x = 3: dy/dx = 2x = 6'],
 ['Physics','How do I find the current through two resistors in series?','A 12 V ideal battery is connected to 2 Ω and 4 Ω resistors in series. Does each resistor get the same voltage?','Series resistances add: R = 2+4 = 6 Ω. The current is I = V/R = 12/6 = 2 A through both resistors.','The voltages differ: V₁ = 2×2 = 4 V and V₂ = 2×4 = 8 V. They add to the battery voltage of 12 V.','12 V → [2 Ω] → [4 Ω]','Series circuit: the current is the same everywhere'],
 ['Computer Science','When should I use BFS instead of DFS?','I need the shortest path between two vertices in an unweighted graph. Why do people recommend a queue instead of recursion?','BFS visits vertices by increasing distance from the start. With equal edge costs, the first discovery of a vertex gives a shortest path in number of edges. Store a parent for each discovered vertex to reconstruct it.','DFS can reach a vertex along a long route first. Both traversals take O(V+E) with adjacency lists, but ordinary DFS does not guarantee a shortest path. For varying nonnegative weights, consider Dijkstra.','A → B → D','A → C → E → D : compare path lengths'],
 ['Chemistry','Why is water bent rather than linear?','Oxygen has two O–H bonds. What makes the H–O–H angle about 104.5° rather than 180°?','Oxygen has two bonding pairs and two lone pairs around it. Four electron domains give approximately tetrahedral electron-domain geometry. Counting only atom positions, the molecular shape is bent.','Lone pairs repel bonding pairs more strongly, compressing the bond angle below the ideal tetrahedral angle of 109.5° to about 104.5°.','H₂O: bent molecular geometry','2 bonding pairs + 2 lone pairs around oxygen'],
 ['Biology','How are mitosis and meiosis different?','I keep mixing up chromosome number and number of daughter cells. What is the clearest way to compare the two processes?','Mitosis usually produces two daughter cells with the same chromosome number as the starting cell. Meiosis has two divisions after one DNA replication and produces four haploid products from a diploid starting cell.','Homologous chromosomes separate in meiosis I; sister chromatids separate in meiosis II. Crossing over and independent assortment contribute to genetic variation.','Mitosis: 1 division → 2 cells','Meiosis: 2 divisions → 4 haploid products'],
 ['Mathematics','How do I choose u in integration by parts?','How should I integrate x·eˣ? I can identify the two factors but I am unsure which to differentiate.','Choose u=x and dv=eˣ dx. Then du=dx and v=eˣ. Using ∫u dv = uv−∫v du gives xeˣ−eˣ+C.','Check by differentiating eˣ(x−1): the product rule gives eˣ(x−1)+eˣ = xeˣ. Choosing a polynomial as u often simplifies the remaining integral.','∫ x·eˣ dx = eˣ(x − 1) + C','Choose u = x and dv = eˣ dx'],
 ['Economics','Movement along demand vs shift in demand?','If the price of coffee falls, is that an increase in demand or an increase in quantity demanded?','A change in the price of coffee itself causes a movement along its demand curve, holding other factors constant. A lower price typically increases quantity demanded.','A change in income, preferences, or the price of a related good can shift the demand curve. For example, greater preference for coffee can increase demand at every price.','Own price changes → movement along curve','Preferences or income changes → possible curve shift'],
 ['Computer Science','Why does binary search require sorted data?','Could we use binary search on any array by checking its middle element first? I want to understand why sorting matters.','Sorted order tells you which half cannot contain the target. If the middle element is smaller than the target in an ascending array, you can safely discard the lower half. Without order, that inference is invalid.','On a sorted random-access array, each step halves the candidate range, giving O(log n) comparisons. For a single search of unsorted data, linear search can be preferable to sorting first.','[2, 5, 8, 12, 16, 23, 38]','Find 23: compare 12, then 23']
];
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
async function main(){
 const names=['Aarav Sharma','Meera Iyer','Kabir Patel','Ananya Rao','Riya Sen','Dev Kulkarni'];
 const users=[];
 for(let i=0;i<names.length;i++) users.push(await db.user.upsert({where:{email:`sample-${i}@doubtsolve.example`},update:{isDemo:true},create:{isDemo:true,name:names[i]+' (Demo)',email:`sample-${i}@doubtsolve.example`,password:await bcrypt.hash(randomBytes(32).toString('hex'),10),bio:'Fictional demo student account. Posts are sample educational discussions, not live user activity.'}}));
 for(let i=0;i<samples.length;i++){
  const [subject,title,body,answer,followup,heading,caption]=samples[i];
  const id=`demo-discussion-v1-${i}`;
  if(await db.doubt.findUnique({where:{id}}))continue;
  const sub=await db.subject.findUnique({where:{name:subject}});if(!sub)throw new Error('Missing subject '+subject);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640"><rect width="1200" height="640" rx="28" fill="#10233f"/><rect x="60" y="64" width="8" height="510" fill="#22c58b"/><text x="100" y="130" fill="#4ee5b2" font-family="Arial" font-size="26">${esc(subject.toUpperCase())} · DEMO STUDY CARD</text><text x="100" y="300" fill="white" font-family="Arial" font-size="38">${esc(heading)}</text><text x="100" y="400" fill="#c3d4ec" font-family="Arial" font-size="25">${esc(caption)}</text><text x="100" y="550" fill="#93a8c4" font-family="Arial" font-size="22">DoubtSolve • Learn together, one question at a time</text></svg>`;
  const uploaded=await cloud.uploader.upload('data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'),{public_id:`doubtsolve/demo/study-${i}`,overwrite:false,resource_type:'image'});
  const date=new Date(Date.now()-(samples.length-i)*6*3600000);
  await db.$transaction(async tx=>{
   await tx.doubt.create({data:{id,title,body:'[Sample discussion]\n\n'+body,imageUrl:uploaded.secure_url,authorId:users[i%6].id,subjectId:sub.id,isSolved:i%3!==2,createdAt:date}});
   for(let j=0;j<2;j++){
    const author=users[(i+j+1)%6];const reply=await tx.reply.create({data:{id:`${id}-reply-${j}`,doubtId:id,authorId:author.id,body:j?followup:answer,isAccepted:j===0&&i%3!==2,createdAt:new Date(+date+(j+1)*3600000)}});
    const voters=users.filter(u=>u.id!==author.id).slice(0,j?2:3);
    await tx.vote.createMany({data:voters.map(u=>({replyId:reply.id,userId:u.id}))});
    await tx.reply.update({where:{id:reply.id},data:{voteCount:voters.length}});
   }
  });
  console.log('Added demo discussion',i+1);
 }
 const Redis=require('ioredis');const redis=new Redis(process.env.REDIS_URL,{maxRetriesPerRequest:1});await redis.del('doubts:popular');await redis.quit();
 console.log('Demo seed complete: 6 accounts, 8 illustrated discussions, 16 answers.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.$disconnect());
