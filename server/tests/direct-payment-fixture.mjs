import assert from "node:assert/strict";
import {cardDesignWithNote, createDesign} from "../../src/modules/design/contracts.ts";
export async function verifiedSender(agent) {
  await agent.call("/api/direct/session");
  const value = await agent.call("/api/direct/verification", "POST", {phone:"+12025550121",smsConsent:true});
  assert.equal(value.status,200,JSON.stringify(value.data));
  const messages=(await agent.call("/api/direct/outbox")).data.messages;
  const code=messages.find(x=>x.kind==="verification").body.match(/code: (\d{6})/)[1];
  assert.equal((await agent.call("/api/direct/verification/confirm","POST",{challengeId:value.data.challengeId,code})).status,200);
}
export const directPayload=(extra={})=>({requestKey:crypto.randomUUID(),sender:{name:"Fixture Sender",email:"sender@example.test"},recipient:{name:"Fixture Recipient",phone:"+12025550122"},design:{...cardDesignWithNote(createDesign("card","Birthday","studio-cherry-v1"), "A few personal words from the test sender."),premiumEdition:"gilded"},gift:null,privacyConsent:true,personalDelivery:true,...extra});
