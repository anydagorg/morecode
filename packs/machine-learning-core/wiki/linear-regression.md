+++
title = "Linear regression"
topics = ["Foundations"]
order = 2
+++

![Ten city bikes sold on Cranklet, by age and price, and the line ŷ = 640 − 45x through the middle of them](visuals/linreg-line.json)

**Linear regression** predicts a number with a straight line through examples. [Cranklet](wiki:ml-foundations#the-marketplace-in-these-lessons), our example marketplace, suggests a price for a city bike from its age, with a line fitted to ten bikes that sold.

$$
ŷ = wx + b
$$

Here x is the bike's age in years, ŷ the price the line predicts, w the weight, −45 (the change for each year), and b the bias, 640 (the price at age 0).

> **More detail.**
>
> - A number to predict, such as a price, makes this **regression**. A yes or no, such as "is this listing a scam?", is **classification**.
> - The examples a model is fitted to are its **training data**. Each has its features (here the age) and its **label** y, the price it really sold for.
> - With more features, each has its own weight, and ŷ is their weighted sum plus b: $$ŷ = w_1 x_1 + w_2 x_2 + b$$.
> - In scikit-learn this is `LinearRegression().fit(X, y)`, with a row of X for each bike. You don't need a library to follow the lessons.

## The errors of a line

![A flat line at the average price is tried on the ten bikes, its gaps are drawn, squared and averaged, and a tilted line has shorter gaps](visuals/linreg-errors.json)

To compare two lines, measure how far each one is from the bikes. Each gap is an error, and the mean of the squared errors is the line's **loss**: one number to make as small as possible.

$$
\text{MSE} = \frac{1}{n} \sum_{i=1}^{n} (ŷ_i - y_i)^2
$$

Here n is how many bikes there are (10), ŷᵢ is the line's price for bike i, and yᵢ the price that bike sold for.

- **Error**: ŷ − y for one bike, in euros, above or below.
- **Squared**: so that errors above and below can't cancel out, and big ones count more.
- **Mean squared error**: 21,330 for the flat line, 2,850 for the tilted one.

> **More detail.**
>
> - The plain errors of the flat line add up to exactly 0: €300 too high on one bike is balanced by misses below on others. A plain sum can't tell a good line from a bad one.
> - The mean squared error is in euros squared, which means little to a person. Its square root, the RMSE, is in euros again ([below](#how-good-the-line-is)).
> - **Loss, error and measure are three things.** An error is one gap, the loss is what training makes small, and a measure is what you report. The mean squared error can be both a loss and a measure.
> - Many books write the loss with ½ in front. That halves every number, but the same line is best.

## The line with the smallest loss

![The mean squared error of each slope, with its best bias: −45 is the bottom, and −35 and −55 both cost 2,850](visuals/linreg-best.json)

Every line has its loss, and one line has the lowest: the **least-squares** line. Fitting the model means finding its w and b. For Cranklet's ten bikes they are −45 and 640.

- **The best bias for a slope** puts the line through the averages: age 5, €415.
- **One bottom**: the loss falls towards it from both sides, and every other line costs more.
- **Two ways to find it**: a formula gives w and b at once, or steps go down the slope of the loss.

> **More detail.**
>
> - The formula is the **normal equation**. It solves for all the weights together, and its work grows fast with the number of features.
> - The steps are **gradient descent**, the next lesson. It also fits models that have no such formula, such as neural networks.
> - scikit-learn's `LinearRegression` solves it directly, with a least-squares solver of SciPy. Its `SGDRegressor` fits the same kind of model step by step.
> - The bottom is a single line as long as the ages are not all the same. Ten bikes of one age give no slope.

## One bike far off

![One more bike, 10 years old and sold for €760: with squared error the line tilts towards it, with absolute error it hardly moves](visuals/linreg-far-off.json)

Squaring makes a big error count for very much, so one bike far from the rest pulls the whole line. With the absolute error, a gap counts only as much as it is long, and the line keeps to most of the bikes.

- **Squared error**: a gap of 300 counts 900 times one of 10.
- **Absolute error**: the gap itself, 30 times one of 10.
- **Look at the bike first**: an extra zero typed in a price is a fix to the data, not to the loss.
- **Choose by what a miss costs**: if one big miss is much worse than many small ones, keep the square.

> **More detail.**
>
> - With the extra bike, the squared-error line is ŷ = 573 − 23x, and the absolute-error line ŷ = 612 − 41x.
> - For each age, least squares aims at the mean price of such bikes, and least absolute error at their median. A few rare, expensive bikes move a mean, not a median.
> - The **Huber loss** is squared for small gaps and absolute for big ones. scikit-learn has it as `HuberRegressor`.
> - A line of least absolute error can always be found through two of the points, which is how the picture's source finds it.

## What a weight means

![With age alone the weight is −45. With age and model year, three sets of weights give the same price, one with +55 for age](visuals/linreg-weights.json)

A weight says how much ŷ changes when its feature goes up by one and the others stay the same. Two features that say the same thing can't change one at a time, so their weights lose that meaning.

- **w = −45**: one year older, €45 less, for city bikes like these ten.
- **Age and model year**: 2026 minus the model year is the age, so they say the same.
- **Many answers**: one set of weights gives +€55 for each year of age, with the same predictions.
- **Keep one of the two**, and the weight can be read again.

> **More detail.**
>
> - Features that say *nearly* the same are called **collinear**. Their weights then swing far with a little noise in the prices, while the predictions barely change.
> - The predictions stay good, so a model used only to predict may keep both. What you can't do is explain it with its weights.
> - Comparing two weights needs features in comparable units: a weight for each year and one for each gram are not on one scale.
> - A weight describes the data, not a cause. These bikes are also older models, and more worn.
> - A penalty on large weights also settles them. That is **regularization**, a lesson of Classical models.

## How good the line is

![The line's errors on the ten bikes, and a table: MAE €36, RMSE €43, R² 0.91, against €120, €146 and 0 for the average](visuals/linreg-measures.json)

Once a line is fitted, say how far off its predictions are. MAE and RMSE are in euros, and R² compares the line with the simplest guess: the average price for every bike.

- **MAE**, mean absolute error: €36, the size of a typical miss.
- **RMSE**, root mean squared error: €43. It grows above the MAE when a few misses are big.
- **R²**: 0.91 of the spread in prices is explained. The average gets 0, and a perfect line 1.
- **On the training data**: these are the ten bikes it was fitted to. Bikes it has never seen give a fairer score.

> **More detail.**
>
> - The RMSE is never below the MAE. They are equal only when every miss is the same size.
> - R² is 1 minus the line's mean squared error divided by the average's: 1 − 1,890 / 21,330 = 0.91.
> - On new bikes R² can be below 0, when the model does worse than the average. scikit-learn's `r2_score` says so too.
> - For people, say it in euros: "the suggested price is about €36 off".
