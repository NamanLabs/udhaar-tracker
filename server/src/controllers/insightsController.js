const insights = require('../utils/insights');

exports.risk = async (req, res, next) => {
  try {
    const analysis = await insights.analyse(req.user._id);
    res.json({
      source: analysis.trained.ready ? 'model' : 'heuristic',
      customers: insights.buildRiskList(analysis),
    });
  } catch (err) {
    next(err);
  }
};

exports.model = async (req, res, next) => {
  try {
    res.json(insights.buildModelReport(await insights.analyse(req.user._id)));
  } catch (err) {
    next(err);
  }
};

exports.forecast = async (req, res, next) => {
  try {
    const days = req.query.days === undefined ? 30 : Number(req.query.days);
    res.json(insights.buildForecast(await insights.analyse(req.user._id), days));
  } catch (err) {
    next(err);
  }
};