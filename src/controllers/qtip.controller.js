import extractQtip from "../extractors/qtip.extractor.js";
export const getQtip = async (req) => extractQtip(req.params.id);
