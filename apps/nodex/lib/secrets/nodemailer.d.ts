// The slice of nodemailer's API `mailer.ts` calls; the package ships no types and `@types/nodemailer` is not installed here.
declare module "nodemailer" {
  interface Transport {
    sendMail(mail: { from: { name: string; address: string }; to: string; subject: string; text: string }): Promise<unknown>;
  }
  const nodemailer: {
    createTransport(options: { host: string; port: number; secure: boolean; auth: { user: string; pass: string } }): Transport;
  };
  export default nodemailer;
}
