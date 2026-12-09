import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { Course } from '../modules/courses/course.model.js';
import { beginnerCourses } from './seeder.js';

const seedCourses = async () => {
  try {
    await mongoose.connect(config.mongodbUri);

    const result = await Course.bulkWrite(
      beginnerCourses.map((course) => ({
        updateOne: {
          filter: { title: course.title },
          update: { $setOnInsert: course },
          upsert: true,
        },
      }))
    );
    await Course.updateOne(
      { title: 'Cookies & Brownies From Scratch', category: 'Cookies & Brownies' },
      { $set: { category: 'Cookies' } }
    );

    console.log(
      `Beginner courses ready: ${result.upsertedCount} added, ${result.matchedCount} already present.`
    );
  } catch (error) {
    console.error('Beginner course seeding failed:', error);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

seedCourses();
