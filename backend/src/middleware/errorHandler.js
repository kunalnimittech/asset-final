import { isDev } from "../config/env.js";


const DUPLICATE = Object.freeze({
  user_email_key: "Somebody already has that email address.",
  asset_serialNumber_key: "An asset with that serial number is already on record.",
  asset_barcode_key: "That barcode is already on another asset.",
  category_name_key: "That category already exists.",
  subcategory_categoryId_name_key: "That sub-category already exists under this category.",
  license_seat_one_active_per_user: "They already have a seat on this licence.",
  team_invite_one_pending_per_pair: "There is already an invite waiting for them.",
  user_permission_userId_permission_key: "That permission is already set for them.",
  role_key_key: "That role already exists.",
  role_name_key: "That role name is already taken.",
  asset_assetNo_key: "Two of you saved at the same moment. Try again.",
  asset_request_requestNo_key: "Two of you saved at the same moment. Try again.",
  bill_billNo_key: "Two of you saved at the same moment. Try again.",
  complaint_complaintNo_key: "Two of you saved at the same moment. Try again.",
  work_order_workOrderNo_key: "Two of you saved at the same moment. Try again.",
  session_token_key: "Sign in again and it should go through.",
});

const spaced = (model) =>
  String(model || "record")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase();

function fromPrisma(err) {
  if (typeof err?.code !== "string" || !/^P\d{4}$/.test(err.code)) return null;
  const index = err.meta?.driverAdapterError?.cause?.constraint?.index;
  const thing = spaced(err.meta?.modelName);
  switch (err.code) {
    case "P2002":
      return { status: 409, message: DUPLICATE[index] || `That ${thing} is already on record.` };
    case "P2003":
      return { status: 409, message: `This ${thing} points at something that has since been removed. Reload the page and try again.` };
    case "P2025":
      return { status: 404, message: `That ${thing} isn't there any more — somebody may have removed it. Reload the page.` };
    case "P2000":
      return { status: 400, message: "One of the values is too long to save." };
    case "P2011":
      return { status: 400, message: "Something that has to be filled in was left blank." };
    case "P2014":
      return { status: 409, message: `That ${thing} still has things attached to it, so it can't be changed this way.` };
    default:
      return null;
  }
}


export function errorHandler(err, _req, res, _next) {
  const mapped = err.status ? null : fromPrisma(err);
  const status = mapped?.status || err.status || 500;
  if (status >= 500 || mapped) console.error(err);

  res.status(status).json({
    error: {
      message: mapped ? mapped.message : status >= 500 && !isDev ? "Internal server error" : err.message,
      ...(err.details && { details: err.details }),
      ...(isDev && status >= 500 && { stack: err.stack }),
    },
  });
}
