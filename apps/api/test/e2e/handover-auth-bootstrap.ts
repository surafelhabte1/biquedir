import { auth } from "@biquedir/auth";
import { disconnectDatabase } from "@biquedir/database";
try {
 const result = await auth.api.signUpEmail({ body: {name:"Handover auth proof", email:"stage22-8b-auth-proof@biquedir.test",password:"Biquedir-Stage22-8B-Proof-2026!"} });
 console.log("AUTH_USER_ID=" + result.user.id);
} finally { await disconnectDatabase(); }
